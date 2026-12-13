import { ArrowRight, CalendarDays, Dumbbell, HeartPulse, Layers3, Move, Pencil, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { weekdays } from '@/data/format'
import type { Plan, Session } from '@/data/schema'

const planTypes = {
  strength: { icon: Dumbbell, label: '力量训练' },
  mobility: { icon: Move, label: '活动度' },
  rest: { icon: HeartPulse, label: '恢复' },
}

interface TrainingProps {
  plans: Plan[]
  active?: Session
  todayPlanId?: string
  openSession: (id: string) => void
  openPlan: (plan: Plan) => void
  editPlan: (plan: Plan) => void
}

export function Training({ plans, active, todayPlanId, openSession, openPlan, editPlan }: TrainingProps) {
  const orderedPlans = [...plans].sort((a, b) => (a.days[0] || 7) - (b.days[0] || 7))
  return (
    <div className="page-enter">
      <div className="page-heading"><div><h1>训练计划<span className="heading-period">.</span></h1><p>管理每周安排，登记实际组数与训练成绩。</p></div></div>
      {active && <div className="panel resume-banner"><span className="icon-well"><Play size={18} /></span><div><strong>{active.plan.name} · 未完成会话</strong><p>{active.localDate} · {active.status === 'paused' ? '已暂停' : '训练中'}</p></div><Button onClick={() => openSession(active.id)}>继续训练<ArrowRight size={16} /></Button></div>}
      <div className="plan-grid">
        {orderedPlans.map((plan) => {
          const { icon: Icon, label } = planTypes[plan.type]
          return (
            <section className={'panel plan-card' + (plan.id === todayPlanId ? ' plan-current' : '')} key={plan.id}>
              <div className="panel-top"><span className="icon-well"><Icon size={20} /></span><span className="state-tag">{plan.id === todayPlanId ? '今日计划' : label}</span></div>
              <div><h2>{plan.name}</h2><p className="plan-english">{plan.english}</p></div>
              <div className="plan-meta"><span><CalendarDays size={16} />{plan.days.map((day) => weekdays[day]).join('、') || '暂未排期'}</span>
                {plan.exercises.length > 0 && <span><Layers3 size={16} />{plan.exercises.length} 个动作</span>}</div>
              <div className="plan-buttons"><Button variant="outline" onClick={() => openPlan(plan)} className="plan-action">查看计划<ArrowRight size={16} /></Button>
                <Button variant="outline" size="icon" onClick={() => editPlan(plan)} aria-label={'编辑 ' + plan.name}><Pencil size={16} /></Button></div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
