import { ArrowRight, CalendarDays, Check, Dumbbell } from 'lucide-react'
import { useState } from 'react'
import { localDay, type Plan, type PlanSnapshot } from '@/data/schema'
import { assignDay, restStrength } from '@/data/records'
import { setTarget } from '@/data/format'
import { useAction } from '@/lib/forms'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { FormError } from './ui/fields'

export function ScheduleDialog({ date, assignment, plans, close }: { date: string; assignment?: string; plans: Plan[]; close: () => void }) {
  const { pending, error, run } = useAction()
  const [value, setValue] = useState(assignment ?? '')
  return <Dialog title="调整当日安排" description={date + ' · 修改这一天的计划。已保存训练保持原有内容。'} close={close}
    footer={<><Button variant="outline" onClick={close}>取消</Button><Button form="schedule-form" type="submit" disabled={pending}><CalendarDays size={16} />保存当日安排</Button></>}>
    <form id="schedule-form" className="record-form" onSubmit={(event) => {
      event.preventDefault()
      void run(async () => { await assignDay(localDay.parse(date), value || undefined); close() })
    }}><label className="field"><span>这一天的计划</span><select value={value} onChange={(event) => setValue(event.target.value)}>
      <option value="">跟随每周计划</option>{plans.map((plan) => <option value={plan.id} key={plan.id}>{plan.name}</option>)}
    </select></label><FormError error={error} /></form>
  </Dialog>
}

export function PlanDetail({ plan, date, canLog, rested, start, edit, close }: {
  plan: PlanSnapshot; date: string; canLog?: boolean; rested?: boolean; start?: () => Promise<unknown>; edit?: () => void; close: () => void
}) {
  const { pending, error, run } = useAction()
  return <Dialog title={plan.name} description={plan.english + ' · ' + date} close={close}
    footer={(edit || canLog) && <>{edit && <Button variant="ghost" onClick={edit}>编辑计划</Button>}
      {canLog && <Button variant="outline" disabled={pending} onClick={() => {
        void run(async () => { await restStrength(date, !rested, plan); close() })
      }}>{rested ? '取消训练休息' : '跳过正式训练'}</Button>}
      {canLog && start && plan.exercises.length > 0 && <Button disabled={pending} onClick={() => { void run(start) }}>
        <Dumbbell size={17} />{plan.type === 'rest' ? '登记轻量活动' : '进入训练会话'}<ArrowRight size={17} />
      </Button>}</>}>
    {plan.type === 'rest' && <p className="callout"><Check size={17} />恢复日没有必做训练，可休息、轻量活动或自行安排低强度有氧。</p>}
    {!!plan.exercises.length && <ol className="exercise-list">
      {plan.exercises.map(({ exercise, movement }, index) => <li key={exercise.id}>
        <span><strong>{movement.name}</strong><small>{movement.english}</small>
          {(exercise.note || movement.difficulty) && <small>{[exercise.note, movement.difficulty].filter(Boolean).join(' · ')}</small>}</span>
        <span>{exercise.sets} 组{exercise.unilateral ? '/侧' : ''} · {setTarget(exercise)}
          <small>{exercise.weightKg ? exercise.weightKg + ' kg' : '自重'}{exercise.superset ? ' · 超级组 ' + exercise.superset : ''}</small>
          <small>{exercise.superset && plan.exercises.slice(index + 1).some(item => item.exercise.superset === exercise.superset && item.exercise.sets >= exercise.sets)
            ? '接下一动作' : exercise.restSeconds ? (exercise.superset || exercise.unilateral ? '轮间 ' : '组间 ') + exercise.restSeconds + ' 秒' : '不计时'}</small></span>
      </li>)}
    </ol>}
    <FormError error={error} />
  </Dialog>
}
