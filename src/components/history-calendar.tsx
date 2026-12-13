import { ArrowRight, ChevronLeft, ChevronRight, CalendarDays, HeartPulse } from 'lucide-react'
import { useState } from 'react'
import type { Data } from '@/data/database'
import { challengeValue, timeLabel } from '@/data/format'
import { historyMarks, historyOn, monthCalendar, moveMonth, progressionLabels } from '@/data/history'
import { restChallenge, restStrength, restWalk } from '@/data/records'
import type { PlanSnapshot, WalkTarget } from '@/data/schema'
import { useAction } from '@/lib/forms'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { FormError } from './ui/fields'

const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const marks = { strength: '正式训练', challenge: '挑战', cardio: '有氧', rest: '休息／跳过', plan: '计划' } as const
type Mark = keyof typeof marks
const markTypes = Object.keys(marks) as Mark[]

export function HistoryCalendar({ date, today, data, select, close }: { date: string; today: string; data: Data; select: (date: string) => void; close: () => void }) {
  const [month, setMonth] = useState((date > today ? today : date).slice(0, 7) + '-01')
  const history = historyMarks(data)
  return <Dialog title="训练历史日历" description="选择日期，查看保存的计划快照、训练与休息记录。" close={close}>
    <div className="history-calendar">
      <div className="calendar-head">
        <Button size="icon" variant="ghost" aria-label="上个月" onClick={() => setMonth(moveMonth(month, -1))}><ChevronLeft size={19} /></Button>
        <strong aria-live="polite">{month.slice(0, 4)} 年 {Number(month.slice(5, 7))} 月</strong>
        <Button size="icon" variant="ghost" aria-label="下个月" disabled={month.slice(0, 7) === today.slice(0, 7)} onClick={() => setMonth(moveMonth(month, 1))}><ChevronRight size={19} /></Button>
      </div>
      <div className="calendar-grid">
        {weekdays.map((item) => <span key={item} className="calendar-weekday">{item}</span>)}
        {monthCalendar(month).map((day) => {
          const record = history.get(day.date)
          const types = record ? markTypes.filter((key) => record[key]) : []
          return <button className={'calendar-day' + (day.inMonth ? '' : ' calendar-muted')} type="button" key={day.date}
            disabled={day.date > today} aria-current={day.date === date ? 'date' : undefined}
            aria-label={day.date + (types.length ? ' · ' + types.map((type) => marks[type]).join('、') : ' · 无记录')}
            onClick={() => { select(day.date); close() }}>
            <strong>{day.label}</strong>
            <span aria-hidden="true">{types.map((type) => <i className={'calendar-mark mark-' + type} key={type} />)}</span>
          </button>
        })}
      </div>
      <div className="calendar-legend">{markTypes.map((type) => <span key={type}><i className={'calendar-mark mark-' + type} />{marks[type]}</span>)}</div>
    </div>
  </Dialog>
}

interface DayHistoryProps {
  data: Data
  date: string
  openPlan: (plan: PlanSnapshot) => void
  openSession: (id: string) => void
  openChallenge: (id: string) => void
  openWalk: (target?: WalkTarget) => void
}

export function DayHistory({ data, date, openPlan, openSession, openChallenge, openWalk }: DayHistoryProps) {
  const [removing, setRemoving] = useState<{ label: string; revoke: () => Promise<unknown> }>()
  const { pending, error, run } = useAction()
  const { day, plan, sessions, challengeLogs, walks, progressions } = historyOn(data, date)
  const names = new Map(data.challenges.map((item) => [item.id, item.name]))
  const rests = [
    ...(day?.strengthRest ? [{ label: '跳过正式训练', revoke: () => restStrength(date, false) }] : []),
    ...(day?.walkRest ? [{ label: '跳过坡度走', revoke: () => restWalk(date, false) }] : []),
    ...(day?.challengeRest ?? []).map((id) => ({ label: (names.get(id) ?? id) + ' · 主动休息', revoke: () => restChallenge(date, id, false) })),
  ]
  return <section className="panel history-panel day-history" aria-label="当日训练记录">
    <div className="panel-top"><div><h2>当日训练记录</h2><p>{date}</p></div>
      {plan && <Button variant="outline" size="small" onClick={() => openPlan(plan)}><CalendarDays size={15} />查看计划快照</Button>}</div>
    {!plan && <p className="field-hint">这天没有保存计划快照。</p>}
    {!sessions.length && !challengeLogs.length && !walks.length && !progressions.length && !rests.length &&
      <p className="empty-inline">这天暂无训练或休息记录。</p>}
    {rests.length > 0 && <div className="callout"><HeartPulse size={19} /><div className="history-rest"><strong>休息与跳过</strong><ul>{rests.map((item) =>
      <li key={item.label}><span>{item.label}</span><Button variant="ghost" size="small" aria-label={'撤销' + item.label} onClick={() => setRemoving(item)}>撤销</Button></li>)}</ul></div></div>}
    <div className="day-history-entries">
      {sessions.map((item) => <div className="mini-record" key={item.id}><span>{timeLabel(item.startedAt)}</span><div><strong>{item.plan.name}</strong><p>{item.status === 'completed' ? '已保存会话' : '未完成会话'}</p></div>
        <Button size="small" variant="ghost" onClick={() => openSession(item.id)}>查看会话<ArrowRight size={15} /></Button></div>)}
      {challengeLogs.map((item) => <div className="mini-record" key={item.id}><span>{timeLabel(item.at)}</span><div><strong>{names.get(item.challengeId) ?? item.challengeId}</strong><p>{challengeValue(item)}</p></div>
        <Button size="small" variant="ghost" onClick={() => openChallenge(item.challengeId)}>查看挑战<ArrowRight size={15} /></Button></div>)}
      {walks.map((item) => <div className="mini-record" key={item.id}><span>{timeLabel(item.at)}</span><div><strong>坡度走</strong><p>{Math.round(item.durationSeconds / 6) / 10} 分钟 · {item.speedKph} km/h · {item.inclinePercent}%</p></div>
        <Button size="small" variant="ghost" onClick={() => openWalk(item.target)}>查看有氧<ArrowRight size={15} /></Button></div>)}
      {progressions.map((item) => <div className="mini-record" key={item.id}><span>{timeLabel(item.at)}</span><div><strong>{names.get(item.challengeId) ?? item.challengeId} · {progressionLabels[item.reason]}</strong>
        <p>{item.from === item.to ? item.to : item.from + ' → ' + item.to}</p></div><span className="state-tag">目标历史</span></div>)}
    </div>
    {removing && <Dialog title="撤销休息记录？" description={date + ' · ' + removing.label} close={() => setRemoving(undefined)}
      footer={<><Button variant="outline" onClick={() => setRemoving(undefined)}>取消</Button><Button disabled={pending} onClick={() => {
        void run(async () => { await removing.revoke(); setRemoving(undefined) })
      }}>确认撤销</Button></>}><FormError error={error} /></Dialog>}
  </section>
}
