import { packWorkbook, type Cell, type Column, type Worksheet } from './xlsx'
import { readData, type Data } from './database'
import type { DateRange } from './analysis'
import { inRange } from './analysis'
import { fatigueLabels, loads, sides, units, weekdays } from './format'
import { historyMarks, historyOn, progressionLabels } from './history'
import { snapshot } from './selectors'
import type { PlanSnapshot } from './schema'

const dateColumn: Column = ['日期', 14, 'yyyy-mm-dd']
const timeColumn: Column = ['本地时间', 23, 'yyyy-mm-dd hh:mm:ss']
const types = { strength: '力量训练', mobility: '活动度训练', rest: '主动恢复' }
const sessionStatus = { active: '进行中', paused: '已暂停', completed: '已保存' }

function dateCell(value: string) {
  return new Date(value + 'T00:00:00Z')
}

function localTimeCell(at: number) {
  const t = new Date(at)
  return new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate(), t.getHours(), t.getMinutes(), t.getSeconds()))
}

export function buildWorkbook(data: Data, range: DateRange) {
  const sheets: Worksheet[] = []
  function sheet(title: string, columns: Column[], rows: Cell[][]) { sheets.push({ title, columns, rows }) }
  const dates = [...historyMarks(data).keys()].filter((date) => inRange(date, range)).sort()
  const names = new Map(data.challenges.map((item) => [item.id, item.name]))
  const groups = new Map<string, typeof data.sets>()
  for (const set of data.sets) if (set.completedAt !== undefined) {
    const rows = groups.get(set.sessionId)
    if (rows) rows.push(set)
    else groups.set(set.sessionId, [set])
  }

  const summary: Cell[][] = []
  const strength: Cell[][] = []
  const challenges: Cell[][] = []
  const progressions: Cell[][] = []
  const walks: Cell[][] = []
  const plans: Cell[][] = []

  function planRows(label: string, date: Date | undefined, plan: PlanSnapshot, week?: string) {
    for (const [index, { exercise, movement }] of plan.exercises.entries()) plans.push([
      label, date, week, plan.name, types[plan.type], plan.loadAreas.map((area) => loads[area]).join('、'), index + 1,
      movement.name, movement.english, exercise.sets, units[exercise.unit], exercise.min, exercise.max, exercise.weightKg,
      exercise.unilateral ? '是' : '否', exercise.restSeconds, exercise.superset, [movement.difficulty, exercise.note].filter(Boolean).join(' · '),
    ])
    if (!plan.exercises.length) plans.push([label, date, week, plan.name, types[plan.type], plan.loadAreas.map((area) => loads[area]).join('、')])
  }

  for (const date of dates) {
    const dayDate = dateCell(date)
    const history = historyOn(data, date)
    const completed = history.sessions.filter((item) => item.status === 'completed')
    summary.push([dayDate, history.plan?.name, completed.length, history.sessions.length - completed.length,
      completed.reduce((sum, item) => sum + (groups.get(item.id)?.length ?? 0), 0), history.challengeLogs.length,
      history.walks.length, history.walks.reduce((sum, item) => sum + item.durationSeconds, 0) / 60,
      history.day?.strengthRest ? '是' : undefined, history.day?.walkRest ? '是' : undefined,
      history.day?.challengeRest?.map((id) => names.get(id) ?? id).join('、'), history.progressions.length])
    if (history.plan) planRows('当日快照', dayDate, history.plan)
    if (history.day?.strengthRest) strength.push([dayDate, undefined, history.plan?.name, '跳过'])
    for (const session of history.sessions) {
      const setRows = groups.get(session.id) ?? []
      if (!setRows.length) strength.push([dayDate, localTimeCell(session.startedAt), session.plan.name, sessionStatus[session.status]])
      const exercises = new Map(session.plan.exercises.map((item) => [item.exercise.id, item.movement]))
      for (const set of setRows) strength.push([
        dayDate, localTimeCell(set.completedAt!), session.plan.name, sessionStatus[session.status], exercises.get(set.exerciseId)?.name,
        exercises.get(set.exerciseId)?.english, set.round, sides[set.side], set.reps, set.weightKg, set.seconds, set.rir,
        session.status === 'completed' ? session.elapsedSeconds / 60 : undefined, set.note,
      ])
      planRows('会话快照', dayDate, session.plan)
    }
    for (const log of history.challengeLogs) challenges.push([dayDate, localTimeCell(log.at), names.get(log.challengeId) ?? log.challengeId, '完成',
      units[log.unit], log.target, log.value, log.right, log.fatigue ? fatigueLabels[log.fatigue] : undefined])
    for (const id of history.day?.challengeRest ?? []) challenges.push([dayDate, undefined, names.get(id) ?? id, '主动休息'])
    for (const item of history.progressions) progressions.push([dayDate, localTimeCell(item.at), names.get(item.challengeId) ?? item.challengeId,
      progressionLabels[item.reason], item.from, item.to])
    for (const log of history.walks) walks.push([dayDate, localTimeCell(log.at), '完成', log.speedKph, log.inclinePercent,
      log.durationSeconds / 60, log.heartRate, log.fatigue ? fatigueLabels[log.fatigue] : undefined, log.note])
    if (history.day?.walkRest) walks.push([dayDate, undefined, '跳过'])
  }
  for (const plan of data.plans) planRows('当前模板', undefined, snapshot(plan, data.movements), plan.days.map((day) => weekdays[day]).join('、'))

  sheet('训练总览', [dateColumn, ['当日快照', 20], ['已保存会话', 14], ['未完成会话', 14], ['已完成会话组数', 17], ['挑战组数', 12],
    ['有氧次数', 12], ['有氧时长（分钟）', 20, '0.##'], ['跳过训练', 13], ['跳过坡度走', 15], ['休息挑战', 31], ['进阶与变更次数', 18]], summary)
  sheet('正式力量训练', [dateColumn, timeColumn, ['计划', 17], ['会话状态', 15], ['动作', 22], ['英文动作', 26], ['组次', 9], ['侧别', 11],
    ['实际次数', 13], ['重量（kg）', 13, '0.##'], ['时长（秒）', 13], ['RIR', 9], ['会话历时（分钟）', 20, '0.##'], ['备注', 36]], strength)
  sheet('每日挑战', [dateColumn, timeColumn, ['挑战', 19], ['状态', 15], ['单位', 12], ['单组目标', 13], ['完成量／左侧', 19], ['右侧完成量', 17], ['主观疲劳', 15]], challenges)
  sheet('挑战进阶历史', [dateColumn, timeColumn, ['挑战', 20], ['决定', 17], ['调整前目标', 16], ['调整后目标', 16]], progressions)
  sheet('坡度走', [dateColumn, timeColumn, ['状态', 14], ['速度（km/h）', 17, '0.##'], ['坡度（%）', 14, '0.##'],
    ['时长（分钟）', 17, '0.##'], ['平均心率（bpm）', 22], ['主观疲劳', 15], ['备注', 36]], walks)
  sheet('训练计划', [['计划来源', 17], dateColumn, ['计划星期', 17], ['计划名', 20], ['训练类型', 15], ['关联负荷', 17], ['顺序', 9],
    ['动作', 22], ['英文动作', 28], ['组数', 10], ['单位', 12], ['目标下限', 13], ['目标上限', 13], ['重量（kg）', 13, '0.##'],
    ['两侧分记', 13], ['休息（秒）', 14], ['超级组', 12], ['备注与变式', 34]], plans)
  return packWorkbook(sheets)
}

export async function downloadExcel(range: DateRange) {
  const bytes = buildWorkbook(await readData(), range)
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'forma-' + range.from + '-to-' + range.to + '.xlsx'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 3000)
}
