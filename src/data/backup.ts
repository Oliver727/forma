import { z } from 'zod'
import { db, readData } from './database'
import {
  challengeSchema, challengeLogSchema, daySchema, movementSchema, planSchema, preferenceSchema,
  progressionSchema, sessionSchema, strengthSetSchema, walkSchema,
} from './schema'

const backupSchema = z.strictObject({
  format: z.literal('forma-backup'), version: z.literal(1),
  exportedAt: z.iso.datetime(),
  data: z.strictObject({
    preferences: z.array(preferenceSchema), movements: z.array(movementSchema), plans: z.array(planSchema),
    sessions: z.array(sessionSchema), sets: z.array(strengthSetSchema), challenges: z.array(challengeSchema),
    challengeLogs: z.array(challengeLogSchema), progressions: z.array(progressionSchema), walks: z.array(walkSchema), days: z.array(daySchema),
  }),
})

export type Backup = z.infer<typeof backupSchema>

export function validateBackup(value: unknown): Backup {
  const result = backupSchema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new Error('不是有效的 Forma 备份。请检查 ' + (issue?.path.join('.') || '文件格式') + '。')
  }
  const { data } = result.data
  if (!data.plans.length || !data.movements.length || !data.challenges.length) {
    throw new Error('备份缺少训练计划、动作库或挑战配置，无法恢复。请检查备份文件。')
  }
  const idTables = [data.movements, data.plans, data.sessions, data.sets, data.challenges, data.challengeLogs, data.progressions, data.walks]
  const keys = [...idTables.map((rows) => rows.map(({ id }) => id)), data.preferences.map(({ key }) => key), data.days.map(({ date }) => date)]
  if (keys.some((values) => new Set(values).size !== values.length)) throw new Error('备份中包含重复记录标识。')

  const moves = new Set(data.movements.map(({ id }) => id))
  const plans = new Set(data.plans.map(({ id }) => id))
  const challenges = new Set(data.challenges.map(({ id }) => id))
  const sessions = new Map(data.sessions.map((session) => [session.id, new Map(session.plan.exercises.map(({ exercise }) => [exercise.id, exercise]))]))
  const logs = new Map(data.challengeLogs.map((log) => [log.id, log.challengeId]))
  const unfinishedSets = new Set(data.sets.filter((set) => set.completedAt === undefined).map(({ id }) => id))
  const stopwatchPreferences = data.preferences.find((item) => item.key === 'stopwatches')
  if (stopwatchPreferences?.key === 'stopwatches' && stopwatchPreferences.value.some(({ id }) =>
    id.startsWith('challenge:') ? !challenges.has(id.slice(10)) : !unfinishedSets.has(id.slice(4)))) {
    throw new Error('备份中有计时器缺少对应的挑战或未完成训练组。')
  }
  const scheduledDays = data.plans.flatMap(({ days }) => days)
  const setSlots = new Set<string>()

  if (new Set(scheduledDays).size !== scheduledDays.length || data.sessions.filter(({ status }) => status !== 'completed').length > 1 ||
    data.plans.some((plan) => plan.exercises.some(({ movementId }) => !moves.has(movementId))) ||
    data.days.some((day) => (day.assignmentId && !plans.has(day.assignmentId)) || day.challengeRest?.some((id) => !challenges.has(id))) ||
    data.challengeLogs.some(({ challengeId }) => !challenges.has(challengeId)) ||
    data.progressions.some(({ challengeId, evidenceId }) => !challenges.has(challengeId) || (evidenceId && logs.get(evidenceId) !== challengeId))) {
    throw new Error('备份中的计划、挑战或会话关系不完整。')
  }

  for (const set of data.sets) {
    const exercise = sessions.get(set.sessionId)?.get(set.exerciseId)
    const slot = JSON.stringify([set.sessionId, set.exerciseId, set.round, set.side])
    if (!exercise || exercise.unilateral === (set.side === 'both') || setSlots.has(slot)) {
      throw new Error('备份中存在无效或重复的训练组。')
    }
    setSlots.add(slot)
  }
  return result.data
}

export async function exportBackup() {
  const backup: Backup = { format: 'forma-backup', version: 1, exportedAt: new Date().toISOString(), data: await readData() }
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'forma-' + backup.exportedAt.slice(0, 10) + '.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function restoreBackup(backup: Backup) {
  const { data } = validateBackup(backup)
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((table) => table.clear()))
    await Promise.all([
      db.preferences.bulkAdd(data.preferences), db.movements.bulkAdd(data.movements), db.plans.bulkAdd(data.plans),
      db.strengthSessions.bulkAdd(data.sessions), db.strengthSets.bulkAdd(data.sets), db.challenges.bulkAdd(data.challenges),
      db.challengeLogs.bulkAdd(data.challengeLogs), db.progressions.bulkAdd(data.progressions), db.walkLogs.bulkAdd(data.walks), db.days.bulkAdd(data.days),
    ])
  })
}
