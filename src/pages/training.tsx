import { ArrowLeftRight, ArrowRight, CalendarDays, Dumbbell, HeartPulse, Layers3, Move, Pencil, Play, Timer } from 'lucide-react'
import { WeekDialog } from '@/components/week-dialog'
import { suggestedRest } from '@/data/defaults'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/fields'
import type { Data } from '@/data/database'
import { dateKey, fromDateKey, loads, weekdays } from '@/data/format'
import { movementMuscle } from '@/data/muscles'
import type { Plan, Session } from '@/data/schema'
import { resolvePlan } from '@/data/selectors'
import { plannedGroupCount } from '@/data/training-display'
import { useAction } from '@/lib/forms'

const planTypes = {
  strength: { icon: Dumbbell, label: '力量训练' },
  mobility: { icon: Move, label: '活动度' },
  rest: { icon: HeartPulse, label: '恢复' },
}

interface TrainingProps {
  data: Data
  today: string
  active?: Session
  todayPlanId?: string
  openSession: (id: string) => void
  openPlan: (plan: Plan, date: string) => void
  editPlan: (plan: Plan) => void
  start: (plan: Plan) => Promise<void>
}

export function Training({ data, today, active, todayPlanId, openSession, openPlan, editPlan, start }: TrainingProps) {
  const orderedPlans = [...data.plans].sort((a, b) => (a.days[0] || 7) - (b.days[0] || 7))
  const onStart = useAction()
  const [selectedDate, setDate] = useState<string>()
  const [tool, setTool] = useState<'week' | 'rest'>()
  const different = data.plans.some(plan => plan.exercises.some(row =>
    suggestedRest.has(row.movementId) && suggestedRest.get(row.movementId) !== row.restSeconds))
  const weekToday = fromDateKey(today)
  const offset = (weekToday.getDay() + 6) % 7
  const dayLabels = Array.from({ length: 7 }, (_, index) => {
    const current = new Date(weekToday.getFullYear(), weekToday.getMonth(), weekToday.getDate() + index - offset)
    const key = dateKey(current)
    return { key, date: current, plan: resolvePlan(data, key) }
  })
  const date = selectedDate && dayLabels.some(({ key }) => key === selectedDate) ? selectedDate : today
  const selected = resolvePlan(data, date)

  return (
    <div className="page-enter">
      <div className="page-heading week-heading"><div><h1>训练计划<span className="heading-period">.</span></h1></div>
        <Button variant="outline" onClick={() => setTool('week')}><ArrowLeftRight size={16} />GPT 周计划</Button>
      </div>
      {tool && <WeekDialog monday={dayLabels[0]!.key} data={data} suggest={tool === 'rest'} close={() => setTool(undefined)} />}
      <section className="panel training-week">
        <div className="panel-top"><div><h2>本周训练安排</h2><p>{dayLabels[0]?.key} 至 {dayLabels.at(-1)?.key}</p></div></div>
        <div className="plan-week-strip" role="group" aria-label="本周训练安排">
          {dayLabels.map(({ key, date: day, plan }) => <button type="button" key={key} aria-current={key === today ? 'date' : undefined}
            aria-label={weekdays[day.getDay()] + ' · ' + day.getDate() + ' 日 · ' + (plan?.name ?? '自由安排')}
            aria-pressed={key === date} onClick={() => setDate(key === today ? undefined : key)}>
            <span>{weekdays[day.getDay()]}<span> · {day.getDate()} 日</span></span>
            <b>{day.getDate()}</b><strong>{plan?.name ?? '自由安排'}</strong>
          </button>)}
        </div>
        <div className="training-week-selection"><p><CalendarDays size={16} /><span>{date}</span> <strong>{selected?.name ?? '待安排'}</strong></p>
          {selected && <Button variant="outline" size="small" onClick={() => openPlan(selected, date)}>查看所选计划<ArrowRight size={16} /></Button>}
        </div>
        {different && <button className="week-recommend" onClick={() => setTool('rest')}><Timer size={16} />查看建议休息时长<ArrowRight size={16} /></button>}
      </section>
      {active && <div className="panel resume-banner"><span className="icon-well"><Play size={18} /></span><div><strong>{active.plan.name} · 未完成会话</strong><p>{active.localDate} · {active.status === 'paused' ? '已暂停' : '训练中'}</p></div><Button onClick={() => openSession(active.id)}>继续训练<ArrowRight size={16} /></Button></div>}
      <FormError error={onStart.error} />
      <div className="plan-grid training-library">
        {orderedPlans.map((plan) => {
          const { icon: Icon, label } = planTypes[plan.type]
          const latest = data.sessions.reduce<string | undefined>((result, session) => session.planId === plan.id && session.status === 'completed'
            && (!result || session.localDate > result) ? session.localDate : result, undefined)
          const muscles = [...new Set(plan.exercises.map(({ movementId }) => movementMuscle(movementId)))].filter((muscle) => muscle !== '未归类')
          return (
            <section className={'panel plan-card' + (plan.id === selected?.id ? ' plan-current' : '')} key={plan.id}>
              <div className="plan-heading"><span className="icon-well" data-type={plan.type}><Icon size={21} /></span>
                <div><h2>{plan.name}</h2><p className="plan-english">{plan.english}</p></div>
                <span className="state-tag">{plan.id === todayPlanId ? '今日计划' : label}</span></div>
              <div className="plan-meta"><span><CalendarDays size={16} />{plan.days.map((day) => weekdays[day]).join('、') || '暂未排期'}</span>
                {plan.exercises.length > 0 && <span><Layers3 size={16} />{plan.exercises.length} 个动作 · {plannedGroupCount(plan.exercises)} 组</span>}</div>
              <dl className="plan-card-facts">
                <div><dt>主要肌群</dt><dd>{muscles.join('、') || plan.loadAreas.map((area) => loads[area]).join('、') || '—'}</dd></div>
                <div><dt>上次实际训练</dt><dd>{latest ?? '尚无记录'}</dd></div>
              </dl>
              <div className="plan-buttons"><Button variant="outline" onClick={() => openPlan(plan, today)} className="plan-action">查看计划<ArrowRight size={16} /></Button>
                {!!plan.exercises.length && (!active || active.planId === plan.id) && <Button disabled={onStart.pending} onClick={() => { void onStart.run(() => start(plan)) }}>{active ? '继续训练' : plan.type === 'rest' ? '登记活动' : '开始训练'}</Button>}
                <Button variant="outline" size="icon" onClick={() => editPlan(plan)} aria-label={'编辑 ' + plan.name}><Pencil size={16} /></Button></div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
