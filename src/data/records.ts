import { db } from './database'
import { dateKey, remaining } from './format'
import {
  challengeLogSchema, challengeSchema, daySchema, movementSchema, planSchema, preferenceSchema, strengthSetSchema, walkSchema,
  type Challenge, type ChallengeLog, type Day, type Movement, type Plan, type PlanSnapshot,
  type Session, type Side, type StrengthSet, type Walk, type WalkDefaults,
} from './schema'
import { progressionOffer, snapshot } from './selectors'

export const newId = () => crypto.randomUUID()

async function writeDay(date: string, change: (current: Day) => Day) {
  await db.days.put(daySchema.parse(change((await db.days.get(date)) ?? { date })))
}

export function assignDay(date: string, assignmentId?: string) {
  return db.transaction('rw', db.days, db.plans, async () => {
    if (assignmentId && !await db.plans.get(assignmentId)) throw new Error('找不到选定的训练计划。')
    await writeDay(date, (day) => ({ ...day, assignmentId }))
  })
}

export function restStrength(date: string, value: boolean, plan?: PlanSnapshot) {
  return db.transaction('rw', db.days, db.strengthSessions, async () => {
    if (value && await db.strengthSessions.where('localDate').equals(date).first()) throw new Error('此日期已有训练会话。可继续或查看当前训练。')
    await writeDay(date, (day) => ({ ...day, strengthRest: value, strengthPlan: value ? plan : undefined }))
  })
}

export function restWalk(date: string, value: boolean, walkTarget?: Walk['target']) {
  return db.transaction('rw', db.days, async () => {
    await writeDay(date, (day) => ({ ...day, walkRest: value, walkTarget: value ? walkTarget : undefined }))
  })
}

export function restChallenge(date: string, challengeId: string, value: boolean) {
  return db.transaction('rw', db.days, async () => {
    await writeDay(date, (day) => ({
      ...day, challengeRest: [...new Set((day.challengeRest ?? []).filter((id) => id !== challengeId).concat(value ? [challengeId] : []))],
    }))
  })
}

export function savePlan(input: Plan, library: Movement[]) {
  const plan = planSchema.parse(input)
  const movements = library.map((item) => movementSchema.parse(item))
  return db.transaction('rw', db.plans, db.movements, async () => {
    const known = new Set((await db.movements.toCollection().primaryKeys()).concat(movements.map(({ id }) => id)))
    if (plan.exercises.some(({ movementId }) => !known.has(movementId))) throw new Error('有动作未加入动作库。')
    if (plan.type !== 'rest' && !plan.exercises.length) throw new Error('训练计划至少需要一个动作。')
    await db.movements.bulkPut(movements)
    const otherPlans = (await db.plans.toArray()).filter((item) => item.id !== plan.id && item.days.some((day) => plan.days.includes(day)))
    await db.plans.bulkPut(otherPlans.map((item) => ({ ...item, days: item.days.filter((day) => !plan.days.includes(day)) })))
    await db.plans.put(plan)
  })
}

export function saveWalkDefaults(value: WalkDefaults) {
  return db.preferences.put(preferenceSchema.parse({ key: 'walkDefaults', value }))
}

function plannedSets(session: Session): StrengthSet[] {
  return session.plan.exercises.flatMap(({ exercise }) => {
    const limbs: Side[] = exercise.unilateral ? ['left', 'right'] : ['both']
    return Array.from({ length: exercise.sets }, (_, round) =>
      limbs.map((side) => ({ id: newId(), sessionId: session.id, exerciseId: exercise.id, round: round + 1, side, weightKg: exercise.weightKg, note: '' }))).flat()
  })
}

export function startSession(planId: string, date: string) {
  return db.transaction('rw', db.strengthSessions, db.strengthSets, db.plans, db.movements, db.days, async () => {
    const existing = await db.strengthSessions.where('status').anyOf('active', 'paused').first()
    if (existing) return existing.id
    const plan = await db.plans.get(planId)
    if (!plan?.exercises.length) throw new Error('此计划没有可登记的训练动作。')
    const now = Date.now()
    if (date !== dateKey(new Date(now))) throw new Error('日期已经切换，请在今日页面开始训练。')
    const frozen = snapshot(plan, await db.movements.toArray())
    const session: Session = {
      id: newId(), localDate: date, planId, plan: frozen, startedAt: now, updatedAt: now,
      runningSince: now, elapsedSeconds: 0, status: 'active', rest: null,
    }
    await db.strengthSessions.add(session)
    await db.strengthSets.bulkAdd(plannedSets(session))
    await writeDay(date, (day) => ({ ...day, strengthRest: false, strengthPlan: day.strengthPlan ?? frozen }))
    return session.id
  })
}

export function sessionSeconds(session: Session, now = Date.now()) {
  return Math.floor(session.elapsedSeconds + (session.runningSince === undefined ? 0 : Math.max(0, now - session.runningSince) / 1000))
}

function changeSession(id: string, change: (session: Session, now: number) => Session) {
  return db.transaction('rw', db.strengthSessions, async () => {
    const session = await db.strengthSessions.get(id)
    if (!session) throw new Error('找不到这次训练。')
    const now = Date.now()
    await db.strengthSessions.put({ ...change(session, now), updatedAt: now })
  })
}

export function toggleSession(id: string) {
  return changeSession(id, (session, now) => {
    if (session.status === 'completed') return session
    if (session.status === 'paused') return { ...session, status: 'active', runningSince: now }
    const rest = session.rest ? { remaining: remaining(session.rest, now) } : null
    return { ...session, status: 'paused', elapsedSeconds: sessionSeconds(session, now), runningSince: undefined, rest }
  })
}

export function setRest(id: string, action: 'pause' | 'resume' | 'skip' | 'set', seconds = 0) {
  return changeSession(id, (session, now) => {
    if (session.status === 'completed') return session
    if (action === 'skip') return { ...session, rest: null }
    if (action === 'set') {
      const rest = seconds ? { remaining: seconds, deadline: session.status === 'active' ? now + seconds * 1000 : undefined } : null
      return { ...session, rest, restDefault: seconds }
    }
    const time = session.rest ? remaining(session.rest, now) : 0
    if (!time) return { ...session, rest: null }
    const deadline = action === 'resume' && session.status === 'active' ? now + time * 1000 : undefined
    return { ...session, rest: { remaining: time, deadline } }
  })
}

type SetValues = Pick<StrengthSet, 'reps' | 'seconds' | 'weightKg' | 'rir' | 'note'>

export async function saveSet(id: string, values: Partial<SetValues>, action: 'draft' | 'complete' | 'correct') {
  return db.transaction('rw', db.strengthSessions, db.strengthSets, async () => {
    const set = await db.strengthSets.get(id)
    const session = set && await db.strengthSessions.get(set.sessionId)
    if (!set || !session) throw new Error('找不到这一组训练。')
    if (action === 'draft' && (set.completedAt !== undefined || session.status === 'completed')) return
    if (action === 'complete' && (session.status !== 'active' || set.completedAt !== undefined)) throw new Error('请先恢复训练，或修改已经完成的组。')
    if (action === 'correct' && set.completedAt === undefined) throw new Error('请选择已完成的组进行修改。')
    const now = Date.now()
    const next = strengthSetSchema.parse({ ...set, ...values, completedAt: action === 'complete' ? now : set.completedAt })
    await db.strengthSets.put(next)
    if (action === 'complete') {
      const exercise = session.plan.exercises.find((item) => item.exercise.id === set.exerciseId)?.exercise
      const duration = session.restDefault ?? exercise?.restSeconds ?? 90
      await db.strengthSessions.put({ ...session, updatedAt: now, rest: duration ? { remaining: duration, deadline: now + duration * 1000 } : null })
    }
  })
}

export function addSet(sessionId: string, exerciseId: string) {
  return db.transaction('rw', db.strengthSessions, db.strengthSets, async () => {
    const session = await db.strengthSessions.get(sessionId)
    const exercise = session?.plan.exercises.find((item) => item.exercise.id === exerciseId)?.exercise
    if (!session || !exercise || session.status === 'completed') throw new Error('只能在进行中的训练添加组。')
    const sets = await db.strengthSets.where('[sessionId+exerciseId]').equals([sessionId, exerciseId]).toArray()
    const round = Math.max(0, ...sets.map((set) => set.round)) + 1
    if (round > 500) throw new Error('动作组数已达到上限。')
    const limbs: Side[] = exercise.unilateral ? ['left', 'right'] : ['both']
    await db.strengthSets.bulkAdd(limbs.map((side) => ({ id: newId(), sessionId, exerciseId, side, round, weightKg: exercise.weightKg, note: '' })))
  })
}

export function deleteSet(id: string) {
  return db.transaction('rw', db.strengthSessions, db.strengthSets, async () => {
    const set = await db.strengthSets.get(id)
    if (!set) return
    const session = await db.strengthSessions.get(set.sessionId)
    if (session?.status === 'completed' && set.completedAt !== undefined) {
      const sets = await db.strengthSets.where('sessionId').equals(session.id).toArray()
      if (sets.filter((item) => item.completedAt !== undefined).length === 1) throw new Error('这是历史会话的最后一组。可在会话底部删除整次记录。')
    }
    await db.strengthSets.delete(id)
  })
}

export function finishSession(id: string) {
  return db.transaction('rw', db.strengthSessions, db.strengthSets, async () => {
    const session = await db.strengthSessions.get(id)
    if (!session || session.status === 'completed') return
    const sets = await db.strengthSets.where('sessionId').equals(id).toArray()
    if (!sets.some((set) => set.completedAt !== undefined)) throw new Error('请先登记至少一组实际完成的训练。')
    const now = Date.now()
    await db.strengthSessions.put({
      ...session, status: 'completed', elapsedSeconds: sessionSeconds(session, now), finishedAt: now, updatedAt: now, runningSince: undefined, rest: null,
    })
  })
}

export function removeSession(id: string) {
  return db.transaction('rw', db.strengthSessions, db.strengthSets, db.days, async () => {
    const session = await db.strengthSessions.get(id)
    if (!session) return
    await db.strengthSets.where('sessionId').equals(id).delete()
    await db.strengthSessions.delete(id)
    const entries = await db.strengthSessions.where('localDate').equals(session.localDate).toArray()
    const day = await db.days.get(session.localDate)
    if (day && !day.strengthRest) await writeDay(session.localDate, (current) => ({ ...current, strengthPlan: entries[0]?.plan }))
  })
}

export function saveChallengeLog(input: Omit<ChallengeLog, 'id' | 'at' | 'target' | 'unit' | 'value' | 'fatigue'> & {
  value: number; fatigue: NonNullable<ChallengeLog['fatigue']>;
}) {
  return db.transaction('rw', db.challenges, db.challengeLogs, db.days, async () => {
    const challenge = await db.challenges.get(input.challengeId)
    if (!challenge) throw new Error('找不到这项挑战。')
    const at = Date.now()
    if (input.localDate !== dateKey(new Date(at))) throw new Error('日期已经切换，请在今日页面登记。')
    await db.challengeLogs.add(challengeLogSchema.parse({ ...input, id: newId(), at, target: challenge.target, unit: challenge.unit }))
    await writeDay(input.localDate, (day) => ({ ...day, challengeRest: day.challengeRest?.filter((id) => id !== challenge.id) }))
  })
}

export function saveChallenge(input: Challenge, reason: 'reduce' | 'manual' = 'manual') {
  const challenge = challengeSchema.parse(input)
  return db.transaction('rw', db.challenges, db.progressions, async () => {
    const previous = await db.challenges.get(challenge.id)
    if (!previous) throw new Error('找不到这项挑战。')
    if (reason === 'reduce' && challenge.target >= previous.target) throw new Error('减量目标必须小于当前目标。')
    if (previous.target !== challenge.target) {
      const at = Date.now()
      await db.progressions.add({ id: newId(), challengeId: challenge.id, at, localDate: dateKey(new Date(at)), from: previous.target, to: challenge.target, reason })
    }
    await db.challenges.put(challenge)
  })
}

function decideProgression(id: string, evidenceId: string, reason: 'increase' | 'maintain') {
  return db.transaction('rw', db.challenges, db.challengeLogs, db.progressions, async () => {
    const challenge = await db.challenges.get(id)
    if (!challenge) throw new Error('找不到这项挑战。')
    const offer = progressionOffer(challenge, await db.challengeLogs.where('challengeId').equals(id).toArray(), await db.progressions.where('challengeId').equals(id).toArray())
    if (!offer || offer.evidenceId !== evidenceId) throw new Error('当前记录已变化，请查看最新的进阶建议。')
    const at = Date.now()
    const to = reason === 'increase' ? offer.to : challenge.target
    if (reason === 'increase') await db.challenges.put({ ...challenge, target: to })
    await db.progressions.add({ id: newId(), challengeId: id, at, localDate: dateKey(new Date(at)), from: challenge.target, to, reason, evidenceId })
  })
}

export const acceptProgression = (id: string, evidenceId: string) => decideProgression(id, evidenceId, 'increase')
export const keepChallenge = (id: string, evidenceId: string) => decideProgression(id, evidenceId, 'maintain')

export function saveWalk(input: Walk) {
  const walk = walkSchema.parse(input)
  return db.transaction('rw', db.walkLogs, db.days, async () => {
    await db.walkLogs.put(walk)
    await writeDay(walk.localDate, (day) => ({ ...day, walkRest: false, walkTarget: day.walkTarget ?? walk.target }))
  })
}

export function removeWalk(id: string) {
  return db.transaction('rw', db.walkLogs, db.days, async () => {
    const walk = await db.walkLogs.get(id)
    if (!walk) return
    await db.walkLogs.delete(id)
    const day = await db.days.get(walk.localDate)
    const remaining = await db.walkLogs.where('localDate').equals(walk.localDate).first()
    if (day && !day.walkRest) await writeDay(walk.localDate, (current) => ({ ...current, walkTarget: remaining?.target }))
  })
}
