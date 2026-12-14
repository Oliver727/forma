import { z } from 'zod'

const id = z.string().min(1).max(150)
const name = z.string().trim().min(1).max(100)
const note = z.string().max(2000)
const stamp = z.number().int().nonnegative().max(8.64e15)
const amount = z.number().int().nonnegative().max(86400)
const weight = z.number().nonnegative().max(1000)
export const localDay = z.iso.date()
export const themeSchema = z.enum(['light', 'dark', 'system'])
export const fatigueSchema = z.enum(['easy', 'moderate', 'hard'])
export const loadSchema = z.enum(['upper', 'lower', 'core'])
export const unitSchema = z.enum(['reps', 'seconds', 'sides'])
export const sideSchema = z.enum(['both', 'left', 'right'])
export const timerSchema = z.strictObject({
  deadline: stamp.optional(), remaining: amount, remainingMs: stamp.optional(),
  durationSeconds: amount.max(3600).optional(), resumeWithSession: z.boolean().optional(), sourceSetId: id.optional(),
})
  .refine((timer) => (timer.deadline === undefined || timer.remaining > 0) &&
    (timer.remainingMs === undefined || Math.ceil(timer.remainingMs / 1000) === timer.remaining))

export const stopwatchSchema = z.strictObject({
  id: z.string().max(220).regex(/^(?:challenge|set):.+$/), elapsedMs: stamp, runningSince: stamp.optional(),
})

export const movementSchema = z.strictObject({
  id, name, english: name, difficulty: z.string().max(100),
})

export const exerciseSchema = z.strictObject({
  id, movementId: id, sets: z.number().int().min(1).max(50),
  unit: unitSchema, min: amount.nullable(), max: amount.nullable(),
  weightKg: weight, restSeconds: amount.max(3600), unilateral: z.boolean(), superset: z.string().max(32), note,
}).refine(({ min, max }) => (min === null && max === null) || (min !== null && max !== null && min > 0 && max >= min), '目标区间无效')
  .refine(({ unit, unilateral }) => unit !== 'sides' || unilateral)

export const planSchema = z.strictObject({
  id, name, english: name, type: z.enum(['strength', 'mobility', 'rest']),
  days: z.array(z.number().int().min(0).max(6)).max(7),
  loadAreas: z.array(loadSchema).max(3),
  exercises: z.array(exerciseSchema).max(50),
}).refine((plan) => new Set(plan.days).size === plan.days.length && new Set(plan.exercises.map((item) => item.id)).size === plan.exercises.length)

const snapshotShape = z.strictObject({
  id, name, english: name, type: z.enum(['strength', 'mobility', 'rest']),
  loadAreas: z.array(loadSchema).max(3),
  exercises: z.array(z.strictObject({ exercise: exerciseSchema, movement: movementSchema })).max(150),
})
export const snapshotSchema = snapshotShape.refine((plan) => new Set(plan.exercises.map(({ exercise }) => exercise.id)).size === plan.exercises.length &&
  plan.exercises.every(({ exercise, movement }) => exercise.movementId === movement.id))

export const sessionSchema = z.strictObject({
  id, localDate: localDay, planId: id, plan: snapshotSchema,
  status: z.enum(['active', 'paused', 'completed']),
  startedAt: stamp, updatedAt: stamp, finishedAt: stamp.optional(),
  elapsedSeconds: z.number().nonnegative().max(315360000), runningSince: stamp.optional(),
  rest: timerSchema.nullable(), restDefault: amount.max(3600).optional(), nextRestSeconds: amount.max(3600).optional(),
}).refine((session) => session.planId === session.plan.id &&
  (session.status === 'active') === (session.runningSince !== undefined) &&
  (session.status === 'completed') === (session.finishedAt !== undefined))

export const strengthSetSchema = z.strictObject({
  id, sessionId: id, exerciseId: id, side: sideSchema, round: z.number().int().min(1).max(500),
  reps: amount.optional(), seconds: amount.optional(), weightKg: weight.optional(),
  rir: z.number().int().nonnegative().max(100).optional(), note,
  completedAt: stamp.optional(),
}).refine((set) => set.completedAt === undefined || Boolean(set.reps || set.seconds), '完成组需要实际完成量')

export const challengeSchema = z.strictObject({
  id, name, english: name, unit: unitSchema, load: loadSchema,
  target: amount.min(1), milestoneMin: amount.min(1), milestoneMax: amount.min(1),
  step: amount.min(1), intervalHours: z.number().nonnegative().max(168), plannedSets: z.number().int().nonnegative().max(50),
}).refine(({ milestoneMin, milestoneMax }) => milestoneMin <= milestoneMax, '阶段目标区间无效')

export const challengeLogSchema = z.strictObject({
  id, challengeId: id, localDate: localDay, at: stamp, unit: unitSchema, target: amount.min(1).optional(),
  value: amount.nullable(), right: amount.optional(), fatigue: fatigueSchema.optional(),
}).refine((log) => log.value === null ? log.target === undefined && log.right === undefined && log.fatigue === undefined
  : log.unit === 'sides' ? log.right !== undefined && log.value + log.right > 0 : log.right === undefined && log.value > 0)

export const progressionSchema = z.strictObject({
  id, challengeId: id, at: stamp, localDate: localDay, from: amount.min(1), to: amount.min(1),
  reason: z.enum(['increase', 'reduce', 'manual', 'maintain']), evidenceId: id.optional(),
}).refine((item) => (item.reason === 'maintain') === (item.from === item.to))

export const walkTargetSchema = z.strictObject({
  speedKph: z.number().nonnegative().max(30),
  inclinePercent: z.number().min(0).max(50),
  minutes: z.number().positive().max(1440),
})

export const walkSchema = z.strictObject({
  id, localDate: localDay, at: stamp, target: walkTargetSchema.optional(),
  speedKph: z.number().nonnegative().max(30),
  inclinePercent: z.number().min(0).max(50),
  durationSeconds: amount.min(1), heartRate: z.number().int().min(1).max(300).optional(),
  fatigue: fatigueSchema.optional(), note,
})

export const daySchema = z.strictObject({
  date: localDay, assignmentId: id.optional(), strengthRest: z.boolean().optional(),
  walkRest: z.boolean().optional(), challengeRest: z.array(id).optional(),
  strengthPlan: snapshotSchema.optional(), walkTarget: walkTargetSchema.optional(),
})

export const preferenceSchema = z.discriminatedUnion('key', [
  z.strictObject({ key: z.literal('theme'), value: themeSchema }),
  z.strictObject({ key: z.literal('walkDefaults'), value: z.strictObject({
    standard: walkTargetSchema, lower: walkTargetSchema, recovery: walkTargetSchema,
  }) }),
  z.strictObject({ key: z.literal('stopwatches'), value: z.array(stopwatchSchema).refine((items) => new Set(items.map(({ id }) => id)).size === items.length) }),
])

export type Theme = z.infer<typeof themeSchema>
export type Fatigue = z.infer<typeof fatigueSchema>
export type LoadArea = z.infer<typeof loadSchema>
export type Unit = z.infer<typeof unitSchema>
export type Side = z.infer<typeof sideSchema>
export type Timer = z.infer<typeof timerSchema>
export type Stopwatch = z.infer<typeof stopwatchSchema>
export type Movement = z.infer<typeof movementSchema>
export type Exercise = z.infer<typeof exerciseSchema>
export type Plan = z.infer<typeof planSchema>
export type PlanSnapshot = z.infer<typeof snapshotSchema>
export type Session = z.infer<typeof sessionSchema>
export type StrengthSet = z.infer<typeof strengthSetSchema>
export type Challenge = z.infer<typeof challengeSchema>
export type ChallengeLog = z.infer<typeof challengeLogSchema>
export type Progression = z.infer<typeof progressionSchema>
export type WalkTarget = z.infer<typeof walkTargetSchema>
export type Walk = z.infer<typeof walkSchema>
export type Day = z.infer<typeof daySchema>
export type Preference = z.infer<typeof preferenceSchema>
export type WalkDefaults = Extract<Preference, { key: 'walkDefaults' }>['value']
