import type { Data } from './database'
import { dateKey, fromDateKey } from './format'

export function historyOn(data: Data, date: string) {
  const day = data.days.find((item) => item.date === date)
  const sessions = data.sessions.filter((item) => item.localDate === date).sort((a, b) => a.startedAt - b.startedAt)
  const challengeLogs = data.challengeLogs.filter((item) => item.localDate === date).sort((a, b) => a.at - b.at)
  const walks = data.walks.filter((item) => item.localDate === date).sort((a, b) => a.at - b.at)
  const progressions = data.progressions.filter((item) => item.localDate === date).sort((a, b) => a.at - b.at)
  return { day, sessions, challengeLogs, walks, progressions, plan: day?.strengthPlan ?? sessions[0]?.plan }
}

export function historyMarks(data: Data) {
  const marks = new Map<string, { strength: boolean; challenge: boolean; cardio: boolean; rest: boolean; plan: boolean }>()
  function mark(date: string, key: 'strength' | 'challenge' | 'cardio' | 'rest' | 'plan') {
    const item = marks.get(date) ?? { strength: false, challenge: false, cardio: false, rest: false, plan: false }
    item[key] = true
    marks.set(date, item)
  }
  for (const item of data.sessions) mark(item.localDate, 'strength')
  for (const item of data.challengeLogs) mark(item.localDate, 'challenge')
  for (const item of data.progressions) mark(item.localDate, 'challenge')
  for (const item of data.walks) mark(item.localDate, 'cardio')
  for (const day of data.days) {
    if (day.strengthRest || day.walkRest || day.challengeRest?.length) mark(day.date, 'rest')
    if (day.strengthPlan || day.assignmentId) mark(day.date, 'plan')
  }
  return marks
}

export function monthCalendar(month: string) {
  const start = fromDateKey(month.slice(0, 7) + '-01')
  const firstWeekday = (start.getDay() + 6) % 7
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), 1 + index - firstWeekday, 12)
    return { date: dateKey(date), label: date.getDate(), inMonth: date.getMonth() === start.getMonth() }
  })
}

export function moveMonth(month: string, offset: number) {
  const start = fromDateKey(month.slice(0, 7) + '-01')
  return dateKey(new Date(start.getFullYear(), start.getMonth() + offset, 1, 12))
}

export const progressionLabels = { increase: '确认进阶', reduce: '主动减量', manual: '调整目标', maintain: '维持目标' } as const
