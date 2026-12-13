import type { Data } from './database'
import { defaultChallenges } from './defaults'
import { dateKey, timeLabel, units } from './format'
import type { Challenge, Exercise } from './schema'

export function plannedGroupCount(exercises: readonly (Exercise | { exercise: Exercise })[]) {
  return exercises.reduce((count, item) => {
    const exercise = 'exercise' in item ? item.exercise : item
    return count + exercise.sets * (exercise.unilateral ? 2 : 1)
  }, 0)
}

export function goalProgress(initial: number, current: number, minimum: number) {
  if (current >= minimum) return 100
  return minimum > initial ? Math.max(0, Math.min(99, Math.floor((current - initial) * 100 / (minimum - initial)))) : 0
}

export function shortTrainingTime(at: number, date: string) {
  return dateKey(new Date(at)) === date ? '今天 ' + timeLabel(at) : timeLabel(at, true).slice(5).replace('-', '/')
}

export function challengeOverview(data: Data, date: string, now: number, areas: readonly Challenge['load'][], recovery: boolean) {
  const restedIds = new Set(data.days.find((item) => item.date === date)?.challengeRest ?? [])
  const definitions = new Map(defaultChallenges.map((item, index) => [item.id, { item, index }]))
  const plans = [...data.challenges].sort((a, b) => (definitions.get(a.id)?.index ?? 99) - (definitions.get(b.id)?.index ?? 99))

  return plans.map((item) => {
    const history = data.challengeLogs.filter((log) => log.challengeId === item.id && log.localDate <= date)
      .sort((a, b) => a.at - b.at)
    const latest = history.at(-1)
    const next = latest === undefined ? undefined : latest.at + item.intervalHours * 3600000
    const today = history.filter((log) => log.localDate === date)
    const measured = today.filter((log) => log.value !== null && log.unit === item.unit)
    const total = measured.reduce((sum, log) => sum + (log.value ?? 0), 0)
    const right = measured.reduce((sum, log) => sum + (log.right ?? 0), 0)
    const best = history.reduce<number | undefined>((value, log) => {
      if (log.value === null || log.unit !== item.unit) return value
      const result = log.right === undefined ? log.value : Math.min(log.value, log.right)
      return value === undefined ? result : Math.max(value, result)
    }, undefined)
    const firstChange = data.progressions.filter((change) => change.challengeId === item.id).sort((a, b) => a.at - b.at)[0]
    const initial = firstChange?.from ?? history.find((log) => log.target !== undefined && log.unit === item.unit)?.target
      ?? definitions.get(item.id)?.item.target ?? item.target
    const rested = restedIds.has(item.id)
    const waiting = next !== undefined && next > now
    const reduced = areas.includes(item.load)
    const status = rested ? { label: '主动休息', tone: 'rest' } : waiting ? { label: '建议等待', tone: 'wait' } :
      reduced ? { label: '建议减量', tone: 'reduce' } : { label: '可以训练', tone: 'ready' }
    const recoveryAdvice = rested ? '已安排主动休息。' : reduced
      ? '与本日训练负荷重叠，可少做一组或跳过。'
      : recovery ? '恢复日可保留轻量组，也可主动休息。' : undefined
    return {
      item, count: today.length, latest, next, rested, status, recoveryAdvice, best, initial,
      reached: best !== undefined && best >= item.milestoneMin,
      progress: goalProgress(initial, item.target, item.milestoneMin),
      lastLabel: latest ? shortTrainingTime(latest.at, dateKey(new Date(now))) : '尚无记录',
      nextLabel: waiting ? shortTrainingTime(next, dateKey(new Date(now))) : latest ? '间隔已满足' : '可按状态安排',
      totalLabel: measured.length ? item.unit === 'sides' ? '左 ' + total + ' / 右 ' + right + ' 次' : total + ' ' + units[item.unit] : '—',
    }
  })
}
