import Dexie, { type EntityTable, type Transaction } from 'dexie'
import { defaultChallenges, defaultMovements, defaultPlans } from './defaults'
import { fromDateKey } from './format'
import type {
  Challenge, ChallengeLog, Day, Movement, Plan, PlanSnapshot, Preference, Progression,
  Session, StrengthSet, Theme, Walk,
} from './schema'

const recordIndexes = {
  preferences: 'key',
  strengthSessions: 'id, localDate, planId, updatedAt',
  challengeLogs: 'id, localDate, [challengeId+localDate], updatedAt',
  walkLogs: 'id, localDate, updatedAt',
}

function seed(tx: Transaction) {
  return Promise.all([
    tx.table('movements').bulkAdd(defaultMovements),
    tx.table('plans').bulkAdd(defaultPlans),
    tx.table('challenges').bulkAdd(defaultChallenges),
  ])
}

interface LegacySession {
  id: string
  localDate: string
  updatedAt: string
  planId: string
  durationSeconds: number
  sets: Array<Pick<StrengthSet, 'reps' | 'seconds' | 'side' | 'weightKg'> & { exerciseId: string; supersetId?: string; restSeconds?: number }>
}

function oldTime(updatedAt: string, localDate: string) {
  const parsed = Date.parse(updatedAt)
  return Number.isFinite(parsed) ? parsed : fromDateKey(localDate).getTime()
}

async function upgrade(tx: Transaction) {
  await seed(tx)
  const sessions = tx.table<LegacySession, string>('strengthSessions')
  const strengthSets = tx.table<StrengthSet, string>('strengthSets')
  for (const old of await sessions.toArray()) {
    const at = oldTime(old.updatedAt, old.localDate)
    const plan = defaultPlans.find(({ id }) => id === old.planId)
    const ids = Array.from(new Set(old.sets.map((set) => set.exerciseId)))
    const exercises = ids.map((id) => {
      const matching = old.sets.filter((set) => set.exerciseId === id)
      const example = matching[0]
      const movement = defaultMovements.find((item) => item.id === id) ?? { id, name: id, english: id, difficulty: '' }
      return { movement, exercise: {
        id, movementId: id, sets: Math.min(matching.length, 50), unit: 'reps' as const, min: null, max: null,
        weightKg: example?.weightKg ?? 0, restSeconds: example?.restSeconds ?? 90,
        unilateral: matching.some((set) => set.side === 'left' || set.side === 'right'), superset: example?.supersetId ?? '', note: '',
      } }
    })
    const snapshot: PlanSnapshot = { id: old.planId, name: plan?.name ?? old.planId, english: plan?.english ?? old.planId, type: plan?.type ?? 'strength', loadAreas: plan?.loadAreas ?? [], exercises }
    const migrated: Session = { id: old.id, planId: old.planId, localDate: old.localDate, plan: snapshot,
      startedAt: Math.max(0, at - old.durationSeconds * 1000), updatedAt: at, finishedAt: at, status: 'completed', elapsedSeconds: old.durationSeconds, rest: null }
    await tx.table<Session, string>('strengthSessions').put(migrated)
    const counters = new Map<string, number>()
    await strengthSets.bulkAdd(old.sets.map((set, index) => {
      const side = set.side ?? 'both'
      const key = set.exerciseId + ':' + side
      const round = (counters.get(key) ?? 0) + 1
      counters.set(key, round)
      return {
        id: old.id + '-set-' + index, sessionId: old.id, exerciseId: set.exerciseId, side, round,
        reps: set.reps, seconds: set.seconds, weightKg: set.weightKg, completedAt: set.reps || set.seconds ? at : undefined, note: '',
      }
    }))
  }
  const challenges = tx.table('challengeLogs')
  for (const old of await challenges.toArray() as Array<{
    id: string; challengeId: string; localDate: string; status: string; amount?: number; unit: string; updatedAt: string
  }>) {
    if (old.status === 'rest') {
      const days = tx.table<Day, string>('days')
      const day = await days.get(old.localDate)
      await days.put({ ...day, date: old.localDate, challengeRest: [...new Set([...(day?.challengeRest ?? []), old.challengeId])] })
      await challenges.delete(old.id)
    } else {
      const migrated: ChallengeLog = { id: old.id, challengeId: old.challengeId, localDate: old.localDate, at: oldTime(old.updatedAt, old.localDate),
        value: old.amount && old.amount > 0 ? old.amount : null, unit: old.unit === '秒' ? 'seconds' : 'reps' }
      await challenges.put(migrated)
    }
  }
  const walks = tx.table('walkLogs')
  for (const old of await walks.toArray() as Array<Pick<Walk, 'id' | 'localDate' | 'durationSeconds' | 'inclinePercent' | 'speedKph'> & { updatedAt: string }>) {
    const migrated: Walk = { id: old.id, localDate: old.localDate, durationSeconds: old.durationSeconds, inclinePercent: old.inclinePercent,
      speedKph: old.speedKph, at: oldTime(old.updatedAt, old.localDate), note: '' }
    await walks.put(migrated)
  }
}

class FormaDatabase extends Dexie {
  preferences!: EntityTable<Preference, 'key'>
  movements!: EntityTable<Movement, 'id'>
  plans!: EntityTable<Plan, 'id'>
  strengthSessions!: EntityTable<Session, 'id'>
  strengthSets!: EntityTable<StrengthSet, 'id'>
  challenges!: EntityTable<Challenge, 'id'>
  challengeLogs!: EntityTable<ChallengeLog, 'id'>
  progressions!: EntityTable<Progression, 'id'>
  walkLogs!: EntityTable<Walk, 'id'>
  days!: EntityTable<Day, 'date'>

  constructor() {
    super('forma')
    this.version(1).stores(recordIndexes)
    this.version(2).stores({
      ...recordIndexes,
      strengthSessions: 'id, localDate, planId, updatedAt, status',
      strengthSets: 'id, sessionId, [sessionId+exerciseId]',
      movements: 'id',
      plans: 'id',
      challenges: 'id',
      challengeLogs: 'id, localDate, [challengeId+localDate], challengeId, at',
      progressions: 'id, challengeId, at',
      walkLogs: 'id, localDate, at',
      days: 'date',
    }).upgrade(upgrade)
    this.on('populate', seed)
  }
}

export const db = new FormaDatabase()

export async function waitForLocalWrites() {
  // Opening an overlapping transaction waits for earlier writes, including draft sets.
  await db.transaction('r', db.tables, () => db.preferences.get('theme'))
}

export async function readData() {
  return db.transaction('r', db.tables, async () => {
    const [preferences, movements, plans, sessions, sets, challenges, challengeLogs, progressions, walks, days] = await Promise.all([
      db.preferences.toArray(), db.movements.toArray(), db.plans.toArray(), db.strengthSessions.toArray(),
      db.strengthSets.toArray(), db.challenges.toArray(), db.challengeLogs.toArray(), db.progressions.toArray(),
      db.walkLogs.toArray(), db.days.toArray(),
    ])
    return { preferences, movements, plans, sessions, sets, challenges, challengeLogs, progressions, walks, days }
  })
}

export type Data = Awaited<ReturnType<typeof readData>>

export const preferences = {
  async getTheme() {
    const entry = await db.preferences.get('theme')
    return entry?.key === 'theme' ? entry.value : undefined
  },
  async setTheme(value: Theme) {
    await db.preferences.put({ key: 'theme', value })
  },
}
