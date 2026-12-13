import type { Data } from './database'
import { defaultChallenges } from './defaults'
import { movementMuscle } from './muscles'
import { dateKey, fromDateKey } from './format'
import type { Challenge, ChallengeLog, Movement, Progression, Session, StrengthSet, Walk } from './schema'

export interface DateRange { from: string; to: string }
export type RangePreset = 7 | 30 | 90 | 180 | 'all' | 'custom'
export interface TrendPoint { date: string; values: Record<string, number | undefined> }

function shiftDay(date: string, offset: number) {
  const day = fromDateKey(date)
  day.setDate(day.getDate() + offset)
  return dateKey(day)
}

export function weekStart(date: string) {
  return shiftDay(date, -((fromDateKey(date).getDay() + 6) % 7))
}

export function earliestDay(data: Data, today: string) {
  let earliest = today
  for (const entries of [data.sessions.filter(({ status }) => status === 'completed'), data.challengeLogs, data.progressions, data.walks]) {
    for (const { localDate } of entries) if (localDate < earliest) earliest = localDate
  }
  return earliest
}

export function analysisRange(preset: RangePreset, today: string, first: string, custom?: DateRange): DateRange {
  if (preset === 'custom' && custom) return custom
  const from = preset === 'all' ? first : shiftDay(today, 1 - (typeof preset === 'number' ? preset : 30))
  return { from, to: today }
}

export function inRange(date: string, range: DateRange) {
  return date >= range.from && date <= range.to
}

function group<T>(items: readonly T[], keyOf: (item: T) => string) {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const existing = groups.get(key)
    if (existing) existing.push(item)
    else groups.set(key, [item])
  }
  return groups
}

function points<T>(items: readonly T[], keyOf: (item: T) => string, project: (items: T[]) => TrendPoint['values']): TrendPoint[] {
  return Array.from(group(items, keyOf), ([date, rows]) => ({ date, values: project(rows) }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

function average(values: (number | undefined)[]) {
  let total = 0
  let count = 0
  for (const value of values) if (value !== undefined) {
    total += value
    count++
  }
  return count ? total / count : undefined
}

function maxValue(values: (number | undefined)[]) {
  return values.reduce<number | undefined>((best, value) => value !== undefined && (best === undefined || value > best) ? value : best, undefined)
}



export type StrengthKind = 'bodyweight' | 'weighted' | 'timed' | 'unclassified'
export const kindLabels: Record<StrengthKind, string> = { bodyweight: '自重', weighted: '负重', timed: '计时', unclassified: '负重未填' }

export interface StrengthEntry {
  date: string
  session: Session
  movement: Movement
  set: StrengthSet
  kind: StrengthKind
}

export function strengthEntries(data: Pick<Data, 'sessions' | 'sets'>): StrengthEntry[] {
  const sessions = new Map(data.sessions.filter(({ status, plan }) => status === 'completed' && plan.type === 'strength').map((session) => [
    session.id, { session, exercises: new Map(session.plan.exercises.map((item) => [item.exercise.id, item])) },
  ]))
  return data.sets.flatMap((set) => {
    if (set.completedAt === undefined || !(set.reps || set.seconds)) return []
    const saved = sessions.get(set.sessionId)
    const item = saved?.exercises.get(set.exerciseId)
    if (!saved || !item) return []
    const timed = Boolean(set.seconds && (item.exercise.unit === 'seconds' || !set.reps))
    const kind: StrengthKind = timed ? 'timed' : set.weightKg === undefined ? 'unclassified' : set.weightKg > 0 ? 'weighted' : 'bodyweight'
    return [{ date: saved.session.localDate, session: saved.session, movement: item.movement, set, kind }]
  }).sort((a, b) => b.date.localeCompare(a.date) || b.session.startedAt - a.session.startedAt ||
    (b.set.completedAt ?? 0) - (a.set.completedAt ?? 0) || a.set.id.localeCompare(b.set.id))
}

function trainingVolume(entry: StrengthEntry) {
  return entry.kind === 'weighted' ? (entry.set.reps ?? 0) * (entry.set.weightKg ?? 0) : undefined
}

function sumVolume(entries: StrengthEntry[]) {
  const volume = entries.reduce((sum, entry) => sum + (trainingVolume(entry) ?? 0), 0)
  return volume > 0 ? volume : undefined
}

function averageRir(entries: StrengthEntry[]) {
  return average(entries.map(({ kind, set }) => kind === 'timed' ? undefined : set.rir))
}

export function strengthOverview(entries: StrengthEntry[]) {
  const distributions = group(entries, ({ movement }) => movementMuscle(movement.id))
  return {
    sets: entries.length,
    sessions: new Set(entries.map(({ session }) => session.id)).size,
    volume: sumVolume(entries),
    rir: averageRir(entries),
    weekly: points(entries, ({ date }) => weekStart(date), (rows) => ({ sets: rows.length })),
    muscles: Array.from(distributions, ([name, rows]) => ({ name, count: rows.length }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN')),
  }
}

function resultScore(entry: StrengthEntry, metric: 'reps' | 'weight' | 'seconds') {
  if (metric === 'seconds') return entry.kind === 'timed' ? entry.set.seconds : undefined
  if (entry.kind === 'unclassified' || entry.kind === 'timed') return undefined
  return metric === 'weight' ? (entry.kind === 'weighted' ? entry.set.weightKg : undefined) : entry.set.reps
}

function personalBest(entries: StrengthEntry[], metric: 'reps' | 'weight' | 'seconds') {
  let best: { value: number; entry: StrengthEntry } | undefined
  for (const entry of entries) {
    const value = resultScore(entry, metric)
    if (value !== undefined && (best === undefined || value > best.value)) best = { value, entry }
  }
  return best
}

export function movementAnalysis(entries: StrengthEntry[], range: DateRange) {
  const selected = entries.filter(({ date }) => inRange(date, range))
  const history = Array.from(group(selected, ({ session }) => session.id), ([, rows]) => {
    const bestReps = personalBest(rows, 'reps')
    const longest = personalBest(rows, 'seconds')
    return {
      session: rows[0]!.session,
      sets: rows.length,
      bestReps: bestReps?.value,
      bestRepsWeight: bestReps?.entry.set.weightKg,
      heaviest: personalBest(rows, 'weight')?.value,
      longest: longest?.value,
      longestWeight: longest?.entry.set.weightKg,
      volume: sumVolume(rows),
      rir: averageRir(rows),
    }
  })
  return {
    overview: strengthOverview(selected),
    daily: points(selected, ({ date }) => date, (rows) => ({
      reps: personalBest(rows, 'reps')?.value,
      weight: personalBest(rows, 'weight')?.value,
      seconds: personalBest(rows, 'seconds')?.value,
      volume: sumVolume(rows),
      rir: averageRir(rows),
    })),
    history,
    best: { reps: personalBest(entries, 'reps'), weight: personalBest(entries, 'weight'), seconds: personalBest(entries, 'seconds') },
  }
}

export function challengeGroupValue(log: ChallengeLog) {
  if (log.value === null) return undefined
  return log.right === undefined ? log.value : Math.min(log.value, log.right)
}

function orderedEvents<T extends { localDate: string; at: number; id: string }>(items: readonly T[]) {
  return [...items].sort((a, b) => a.localDate.localeCompare(b.localDate) || a.at - b.at || a.id.localeCompare(b.id))
}

export function challengeAnalysis(challenge: Challenge, logs: ChallengeLog[], changes: Progression[], range: DateRange) {
  const history = orderedEvents(changes.filter(({ challengeId }) => challengeId === challenge.id))
  const entries = orderedEvents(logs.filter(({ challengeId, unit }) => challengeId === challenge.id && unit === challenge.unit))
  const initial = history[0]?.from ?? entries.find((log) => log.target !== undefined)?.target
    ?? defaultChallenges.find(({ id, unit }) => id === challenge.id && unit === challenge.unit)?.target ?? challenge.target
  const best = maxValue(entries.map(challengeGroupValue))
  const inSelection = entries.filter(({ localDate }) => inRange(localDate, range))
  const actual = group(inSelection, ({ localDate }) => localDate)
  const records = orderedEvents([
    ...history.map((change) => ({ ...change, target: change.to, priority: 1 })),
    ...entries.flatMap((log) => log.target === undefined ? [] : [{ ...log, target: log.target, priority: 0 }]),
  ]).sort((a, b) => a.localDate.localeCompare(b.localDate) || a.at - b.at || a.priority - b.priority || a.id.localeCompare(b.id))
  const dates = Array.from(new Set([
    range.from, range.to, ...actual.keys(),
    ...records.filter(({ localDate }) => inRange(localDate, range)).map(({ localDate }) => localDate),
  ])).sort()
  let target = initial
  let index = 0
  const ability = dates.map((date) => {
    for (let next = records[index]; next && next.localDate <= date; next = records[index]) {
      target = next.target
      index++
    }
    return { date, values: { target, best: maxValue((actual.get(date) ?? []).map(challengeGroupValue)) } }
  })
  const daily = points(inSelection, ({ localDate }) => localDate, (rows) => {
    const measured = rows.filter((row) => row.value !== null)
    const rated = rows.filter((row) => row.fatigue !== undefined)
    return {
      sets: rows.length,
      total: measured.length ? measured.reduce((sum, row) => sum + (row.value ?? 0), 0) : undefined,
      right: challenge.unit === 'sides' && measured.length ? measured.reduce((sum, row) => sum + (row.right ?? 0), 0) : undefined,
      easy: rated.length ? rated.filter(({ fatigue }) => fatigue === 'easy').length : undefined,
      moderate: rated.length ? rated.filter(({ fatigue }) => fatigue === 'moderate').length : undefined,
      hard: rated.length ? rated.filter(({ fatigue }) => fatigue === 'hard').length : undefined,
    }
  })
  return {
    initial, best, ability, daily, logs: inSelection.length,
    history: history.filter(({ localDate }) => inRange(localDate, range)).reverse(),
    percent: best === undefined ? 0 : Math.min(100, Math.floor(best / challenge.milestoneMin * 100)),
    achieved: best !== undefined && best >= challenge.milestoneMin,
  }
}

function weightedAverage(walks: Walk[], field: 'speedKph' | 'inclinePercent' | 'heartRate') {
  let total = 0
  let time = 0
  for (const walk of walks) {
    const value = walk[field]
    if (value === undefined) continue
    total += value * walk.durationSeconds
    time += walk.durationSeconds
  }
  return time > 0 ? total / time : undefined
}

function cardioValues(walks: Walk[]) {
  return {
    minutes: walks.reduce((sum, walk) => sum + walk.durationSeconds, 0) / 60,
    speed: weightedAverage(walks, 'speedKph'),
    incline: weightedAverage(walks, 'inclinePercent'),
    heartRate: weightedAverage(walks, 'heartRate'),
  }
}

export function cardioAnalysis(walks: Walk[], range: DateRange) {
  const logs = orderedEvents(walks.filter(({ localDate }) => inRange(localDate, range))).reverse()
  return { logs, ...cardioValues(logs),
    daily: points(logs, ({ localDate }) => localDate, cardioValues),
    weekly: points(logs, ({ localDate }) => weekStart(localDate), cardioValues),
  }
}
