import type { Challenge, ChallengeLog, Exercise, Fatigue, LoadArea, Side, Timer, Unit } from './schema'
import { remainingMilliseconds } from './timekeeping'

export const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const
export const loads: Record<LoadArea, string> = { upper: '上肢', lower: '下肢', core: '核心' }
export const units: Record<Unit, string> = { reps: '次', sides: '次/侧', seconds: '秒' }
export const fatigueLabels: Record<Fatigue, string> = { easy: '轻松', moderate: '适中', hard: '困难' }
export const sides: Record<Side, string> = { both: '双侧', left: '左侧', right: '右侧' }

function pad(n: number) { return String(n).padStart(2, '0') }

export function dateKey(date: Date) {
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
}

export function fromDateKey(key: string) {
  return new Date(key + 'T12:00:00')
}

export function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(whole / 60)
  return pad(minutes) + ':' + pad(whole % 60)
}

export function timeLabel(at: number, includeDay = false) {
  const date = new Date(at)
  return (includeDay ? dateKey(date) + ' ' : '') + pad(date.getHours()) + ':' + pad(date.getMinutes())
}

export function elapsedLabel(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60000))
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return minutes + ' 分钟前'
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return hours + ' 小时' + (minutes % 60 ? ' ' + minutes % 60 + ' 分钟' : '') + '前'
  return Math.floor(hours / 24) + ' 天前'
}

export function setTarget(exercise: Exercise) {
  if (exercise.min === null) return '时长自定'
  const target = exercise.min === exercise.max ? String(exercise.min) : exercise.min + '–' + exercise.max
  return target + ' ' + (exercise.unit === 'seconds' && exercise.unilateral ? '秒/侧' : units[exercise.unit])
}

export function challengeValue(log: ChallengeLog) {
  if (log.value === null) return '完成量未登记'
  return log.unit === 'sides' ? '左 ' + log.value + ' / 右 ' + log.right + ' 次' : log.value + ' ' + units[log.unit]
}

export function stageLabel(item: Challenge) {
  return (item.milestoneMin === item.milestoneMax ? item.milestoneMin : item.milestoneMin + '–' + item.milestoneMax) + ' ' + units[item.unit]
}

export function remaining(timer: Timer, now: number) {
  return Math.ceil(remainingMilliseconds(timer, now) / 1000)
}
