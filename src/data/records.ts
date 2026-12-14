import { db } from './database'
import { dateKey, fromDateKey } from './format'
import { challengeTimerId, consumeStopwatch, setTimerId, updateSessionStopwatches } from './activity-timers'
import { changeRest, pauseRest, resumeRest, startRest, type RestAction } from './timekeeping'
import { restRound } from './rest-round'
import {
  challengeLogSchema, challengeSchema, daySchema, movementSchema, planSchema, preferenceSchema, strengthSetSchema, walkSchema,
  type Challenge, type ChallengeLog, type Day, type Movement, type Plan, type PlanSnapshot,
  type Session, type Side, type StrengthSet, type Walk, type WalkDefaults,
} from './schema'
import { progressionOffer, snapshot } from './selectors'

export const newId = () => crypto.randomUUID()

async function writeDay(date: string, change: (current: Day) => Day, capturePlan = false) {
  const current = (await db.days.get(date)) ?? { date }
  if (capturePlan && !current.strengthPlan) {
    const plan = current.assignmentId ? await db.plans.get(current.assignmentId)
      : (await db.plans.toArray()).find((item) => item.days.includes(fromDateKey(date).getDay()))
    if (plan) current.strengthPlan = snapshot(plan, await db.movements.toArray())
  }
  await db.days.put(daySchema.parse(change(current)))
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
    await writeDay(date, (day) => ({ ...day, strengthRest: value, strengthPlan: day.strengthPlan ?? (value ? plan : undefined) }))
  })
}

export function restWalk(date: string, value: boolean, walkTarget?: Walk['target']) {
  return db.transaction('rw', db.days, db.plans, db.movements, async () => {
    await writeDay(date, (day) => ({ ...day, walkRest: value, walkTarget: day.walkTarget ?? (value ? walkTarget : undefined) }), value && date === dateKey(new Date()))
  })
}

export function restChallenge(date: string, challengeId: string, value: boolean) {
  return db.transaction('rw', db.days, db.plans, db.movements, async () => {
    await writeDay(date, (day) => ({
      ...day, challengeRest: [...new Set((day.challengeRest ?? []).filter((id) => id !== challengeId).concat(value ? [challengeId] : []))],
    }), value && date === dateKey(new Date()))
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
    await writeDay(date, (day) => ({ ...day, strengthRest: false, strengthPlan: day.strengthPlan ?? frozen }), true)
    return session.id
  })
}

export function sessionSeconds(session: Session, now = Date.now()) {
  return Math.floor(sessionElapsed(session, now))
}

function sessionElapsed(session: Session, now: number) {
  return session.elapsedSeconds + (session.runningSince === undefined ? 0 : Math.max(0, now - session.runningSince) / 1000)
}

function changeSession(id: string, change: (session: Session, now: number) => Session | Promise<Session>) {
  const now = Date.now()
  return db.transaction('rw', db.strengthSessions, db.strengthSets, db.preferences, async () => {
    const session = await db.strengthSessions.get(id)
    if (!session) throw new Error('找不到这次训练。')
    await db.strengthSessions.put({ ...await change(session, now), updatedAt: now })
  })
}

export function toggleSession(id: string) {
  return changeSession(id, async (session, now) => {
    if (session.status === 'completed') return session
    if (session.status === 'paused') return {
      ...session, status: 'active', runningSince: now,
      rest: session.rest?.resumeWithSession ? resumeRest(session.rest, now) : session.rest,
    }
    const rest = pauseRest(session.rest, now, true)
    const sets = await db.strengthSets.where('sessionId').equals(id).primaryKeys()
    await updateSessionStopwatches(sets, 'freeze', now)
    return { ...session, status: 'paused', elapsedSeconds: sessionElapsed(session, now), runningSince: undefined, rest }
  })
}

export function setRest(id: string, action: RestAction) {
  return changeSession(id, (session, now) => changeRest(session, action, now))
}

type SetValues = Pick<StrengthSet, 'reps' | 'seconds' | 'weightKg' | 'rir' | 'note'>

export async function saveSet(id: string, values: Partial<SetValues>, action: 'draft' | 'complete' | 'correct', useStopwatch = false) {
  return db.transaction('rw', db.strengthSessions, db.strengthSets, db.preferences, async () => {
    const set = await db.strengthSets.get(id)
    const session = set && await db.strengthSessions.get(set.sessionId)
    if (!set || !session) throw new Error('找不到这一组训练。')
    if (action === 'draft' && (set.completedAt !== undefined || session.status === 'completed')) return
    if (action === 'complete' && (session.status !== 'active' || set.completedAt !== undefined)) throw new Error('请先恢复训练，或修改已经完成的组。')
    if (action === 'correct' && set.completedAt === undefined) throw new Error('请选择已完成的组进行修改。')
    const now = Date.now()
    const timed = action === 'complete' ? await consumeStopwatch(setTimerId(id), now) : undefined
    const timing = useStopwatch && timed !== undefined ? { seconds: timed } : {}
    const next = strengthSetSchema.parse({ ...set, ...values, ...timing, completedAt: action === 'complete' ? now : set.completedAt })
    await db.strengthSets.put(next)
    if (action === 'complete') {
      const rows = await db.strengthSets.where('sessionId').equals(session.id).toArray()
      const more = rows.some(row => row.completedAt === undefined)
      const round = restRound(session, rows, next)
      const duration = session.nextRestSeconds ?? session.restDefault ?? round.planSeconds
      await db.strengthSessions.put({
        ...session, updatedAt: now,
        rest: more && round.complete ? startRest(duration, now, set.id) : null,
        nextRestSeconds: more && !round.complete ? session.nextRestSeconds : undefined,
      })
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
  return db.transaction('rw', db.strengthSessions, db.strengthSets, db.preferences, async () => {
    const set = await db.strengthSets.get(id)
    if (!set) return
    const session = await db.strengthSessions.get(set.sessionId)
    if (session?.status === 'completed' && set.completedAt !== undefined) {
      const sets = await db.strengthSets.where('sessionId').equals(session.id).toArray()
      if (sets.filter((item) => item.completedAt !== undefined).length === 1) throw new Error('这是历史会话的最后一组。可在会话底部删除整次记录。')
    }
    await consumeStopwatch(setTimerId(id), Date.now())
    await db.strengthSets.delete(id)
    if (session?.rest && (session.rest.sourceSetId === id || (set.completedAt === undefined &&
      !await db.strengthSets.where('sessionId').equals(session.id).and(row => row.completedAt === undefined).first()))) {
      await db.strengthSessions.put({ ...session, updatedAt: Date.now(), rest: null })
    }
  })
}

export function finishSession(id: string) {
  return db.transaction('rw', db.strengthSessions, db.strengthSets, db.preferences, async () => {
    const session = await db.strengthSessions.get(id)
    if (!session || session.status === 'completed') return
    const sets = await db.strengthSets.where('sessionId').equals(id).toArray()
    if (!sets.some((set) => set.completedAt !== undefined)) throw new Error('请先登记至少一组实际完成的训练。')
    const now = Date.now()
    await updateSessionStopwatches(sets.map((set) => set.id), 'discard', now)
    await db.strengthSessions.put({
      ...session, status: 'completed', elapsedSeconds: sessionElapsed(session, now), finishedAt: now, updatedAt: now, runningSince: undefined, rest: null,
    })
  })
}

export function removeSession(id: string) {
  return db.transaction('rw', db.strengthSessions, db.strengthSets, db.preferences, async () => {
    const session = await db.strengthSessions.get(id)
    if (!session) return
    const sets = await db.strengthSets.where('sessionId').equals(id).primaryKeys()
    await updateSessionStopwatches(sets, 'discard', Date.now())
    await db.strengthSets.where('sessionId').equals(id).delete()
    await db.strengthSessions.delete(id)
  })
}

type ChallengeValues = Pick<ChallengeLog, 'right' | 'fatigue'> & { value: number }
export type ChallengeReceipt = { id: string; wasResting: boolean }

export function saveChallengeLog(input: ChallengeValues & Pick<ChallengeLog, 'challengeId' | 'localDate'>,
  options: { id?: string; stopwatch?: boolean; quick?: boolean } = {}) {
  const id = options.id ?? (options.quick ? 'quick-' : '') + newId()
  const at = Date.now()
  return db.transaction('rw', [db.challenges, db.challengeLogs, db.days, db.preferences, db.plans, db.movements], async () => {
    if (await db.challengeLogs.get(id)) return
    const challenge = await db.challenges.get(input.challengeId)
    if (!challenge) throw new Error('找不到这项挑战。')
    if (input.localDate !== dateKey(new Date(at))) throw new Error('日期已经切换，请在今日页面登记。')
    if (options.quick) {
      const duplicate = await db.challengeLogs.where('challengeId').equals(challenge.id).and((log) =>
        log.id.startsWith('quick-') && log.localDate === input.localDate && Math.abs(at - log.at) < 1000).first()
      if (duplicate) return
    }
    const timed = challenge.unit === 'seconds' ? await consumeStopwatch(challengeTimerId(challenge.id), at) : undefined
    const value = options.quick ? challenge.target : options.stopwatch && timed !== undefined ? timed : input.value
    const right = options.quick && challenge.unit === 'sides' ? challenge.target : input.right
    const previousDay = await db.days.get(input.localDate)
    await db.challengeLogs.add(challengeLogSchema.parse({ ...input, id, at, value, right, target: challenge.target, unit: challenge.unit }))
    await writeDay(input.localDate, (day) => ({ ...day, challengeRest: day.challengeRest?.filter((id) => id !== challenge.id) }), true)
    return { id, wasResting: Boolean(previousDay?.challengeRest?.includes(challenge.id)) }
  })
}

export function correctChallengeLog(id: string, values: ChallengeValues) {
  return db.transaction('rw', db.challengeLogs, async () => {
    const log = await db.challengeLogs.get(id)
    if (!log) throw new Error('找不到这组挑战记录。')
    await db.challengeLogs.put(challengeLogSchema.parse({ ...log, ...values }))
  })
}

export function deleteChallengeLog(id: string, restoreRest = false) {
  return db.transaction('rw', db.challengeLogs, db.progressions, db.days, async () => {
    const log = await db.challengeLogs.get(id)
    if (!log) return
    const decisions = await db.progressions.where('challengeId').equals(log.challengeId).and((item) => item.evidenceId === id).toArray()
    await db.progressions.bulkPut(decisions.map((item) => ({ ...item, evidenceId: undefined })))
    await db.challengeLogs.delete(id)
    if (restoreRest) {
      const later = await db.challengeLogs.where('[challengeId+localDate]').equals([log.challengeId, log.localDate]).and((item) => item.at >= log.at).first()
      if (!later) await writeDay(log.localDate, (day) => ({ ...day, challengeRest: [...new Set([...(day.challengeRest ?? []), log.challengeId])] }))
    }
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
  return db.transaction('rw', db.walkLogs, db.days, db.plans, db.movements, async () => {
    const existing = await db.walkLogs.get(walk.id)
    if (!existing && walk.localDate !== dateKey(new Date())) throw new Error('日期已经切换，请在今日页面登记。')
    await db.walkLogs.put(walk)
    if (!existing) await writeDay(walk.localDate, (day) => ({ ...day, walkRest: false, walkTarget: day.walkTarget ?? walk.target }), true)
  })
}

export function removeWalk(id: string) {
  return db.transaction('rw', db.walkLogs, db.days, async () => {
    const walk = await db.walkLogs.get(id)
    if (!walk) return
    await db.walkLogs.delete(id)
  })
}
