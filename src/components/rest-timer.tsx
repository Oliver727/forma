import { ArrowRight, Check, Minimize2, Pause, Play, SlidersHorizontal, Timer } from 'lucide-react'
import { useState } from 'react'
import { restPresets } from '@/data/defaults'
import { clock, remaining, setTarget, sides } from '@/data/format'
import { setRest } from '@/data/records'
import { restRound } from '@/data/rest-round'
import type { Exercise, Session, StrengthSet } from '@/data/schema'
import type { RestAction } from '@/data/timekeeping'
import { useAction } from '@/lib/forms'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { Field, FormError } from './ui/fields'

type Next = { set: StrengthSet; name: string; exercise: Exercise }

function NextSet({ next }: { next: Next }) {
  const { set, name, exercise } = next
  return <a className="next-set" href={'#set-' + set.id} onClick={(event) => {
    event.preventDefault()
    const element = document.getElementById('set-' + set.id)
    element?.scrollIntoView({ block: 'center' })
    element?.querySelector<HTMLInputElement>('input:not([readonly]):not([disabled])')?.focus({ preventScroll: true })
  }}>
    <span>前往下一组：{name} · 第 {set.round} 组{set.side !== 'both' ? ' · ' + sides[set.side] : ''}</span>
    <small>{setTarget(exercise)} · {exercise.weightKg ? exercise.weightKg + ' kg' : '自重'}</small>
    <ArrowRight size={16} />
  </a>
}

interface RestProps {
  session: Session
  rows: StrengthSet[]
  next: Next
  now: number
}

export function RestTimer({ session, rows, next, now }: RestProps) {
  const [compact, setCompact] = useState(false)
  const [options, setOptions] = useState<{ current: boolean; seconds: number }>()
  const { run, pending, error, setError } = useAction()
  const timer = session.rest
  const left = timer ? remaining(timer, now) : 0
  const running = timer?.deadline !== undefined
  const done = running && !left
  const active = left > 0
  const { planSeconds, sameRound } = restRound(session, rows, next.set)
  const upcoming = session.nextRestSeconds ?? session.restDefault ?? planSeconds
  const duration = active && timer ? timer.durationSeconds ?? timer.remaining : upcoming
  const first = !rows.some(row => row.completedAt !== undefined) && next.set.round === 1
  const hint = sameRound ? next.exercise.superset ? '继续超级组' : '换侧继续'
    : session.nextRestSeconds !== undefined ? '下次休息' : session.restDefault !== undefined ? '本场休息'
      : next.exercise.superset || next.exercise.unilateral ? '每轮休息' : '组间休息'
  const status = active ? running ? '计时中' : '计时已暂停' : done ? '休息结束' : hint

  function change(action: RestAction) {
    void run(async () => {
      await setRest(session.id, action)
      setOptions(undefined)
    })
  }

  return <>
    <span className="sr-only" role="status">{done && '休息结束，下一组' + next.name}</span>
    {compact ? <Button variant="outline" className="rest-float" data-done={done} onClick={() => setCompact(false)} aria-label="展开组间休息计时器">
      <Timer size={17} /><span>{status}</span><strong aria-label="剩余休息时间">{clock(left)}</strong>
    </Button> : <section className="panel rest-timer" data-active={active} data-done={done} aria-label="组间休息">
      <div className="rest-line">
        <div className="rest-readout">
          {!active && (done ? <Check size={18} /> : <Timer size={18} />)}
          <span>{status}</span>
          <strong className="timer-number" aria-label="剩余休息时间" hidden={!active}>{clock(left)}</strong>
          {!active && !done && !sameRound && <strong>{upcoming ? upcoming + ' 秒' : '不计时'}</strong>}
        </div>
        {active && <>
          <Button variant="ghost" size="icon" disabled={pending} aria-label="减少休息 15 秒" onClick={() => change({ type: 'adjust', delta: -15 })}>−15</Button>
          <Button variant="ghost" size="icon" disabled={pending || left >= 3600} aria-label="增加休息 15 秒" onClick={() => change({ type: 'adjust', delta: 15 })}>+15</Button>
          <Button className="rest-pause" size="icon" variant="ghost" disabled={pending || session.status === 'paused'} aria-label={running ? '暂停计时' : '继续计时'}
            onClick={() => change({ type: running ? 'pause' : 'resume' })}>{running ? <Pause size={17} /> : <Play size={17} />}</Button>
          <Button className="rest-skip" variant="ghost" disabled={pending} aria-label="跳过休息" onClick={() => change({ type: 'skip' })}>跳过</Button>
        </>}
        <Button variant="ghost" size="icon" aria-label="设置休息时长" onClick={() => { setError(''); setOptions({ current: active, seconds: duration }) }}><SlidersHorizontal size={18} /></Button>
        <Button className="rest-min" size="icon" variant="ghost" aria-label="最小化组间休息计时器" onClick={() => setCompact(true)}><Minimize2 size={16} /></Button>
      </div>
      {(!first || active || done) && <NextSet next={next} />}
      {active && <progress aria-label="休息剩余比例" max={Math.max(duration, left)} value={left} />}
    </section>}
    {compact && <NextSet next={next} />}
    {!options && <FormError error={error} />}
    {options && <Dialog title="设置休息时长" close={() => setOptions(undefined)}
      description={options.current ? '应用后从设定时长重新计时，已暂停的计时器保持暂停。' : '完成下一轮后生效。设为 0 秒可跳过休息。'}
      footer={<><Button variant="outline" onClick={() => setOptions(undefined)}>取消</Button>
        <Button form="rest-settings" type="submit" disabled={pending || options.current !== active}>应用时长</Button></>}>
      <form className="rest-settings" id="rest-settings" onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        change({ type: 'set', current: options.current, seconds: Number(form.get('rest')), scope: form.get('scope') === 'session' ? 'session' : 'once' })
      }}>
        {options.current !== active && <p role="alert">休息状态已变化，请关闭后重新设置。</p>}
        <Field label="休息秒数" name="rest" type="number" inputMode="numeric" min={0} max={3600} required defaultValue={options.seconds} />
        <div className="rest-presets">{restPresets.map(seconds =>
          <Button key={seconds} type="button" variant="ghost" onClick={event => {
            const input = event.currentTarget.form?.elements.namedItem('rest')
            if (input instanceof HTMLInputElement) input.value = String(seconds)
          }}>{seconds} 秒</Button>)}</div>
        <fieldset><legend>应用范围</legend>
          <label><input type="radio" name="scope" value="once" defaultChecked />{options.current ? '仅本次休息' : '仅下次休息'}</label>
          <label><input type="radio" name="scope" value="session" />{options.current ? '本次及后续组' : '应用到后续组'}<small>仅限本场训练</small></label>
        </fieldset>
        <div className="rest-rule">
          <span>下一轮计划时长 {planSeconds} 秒{session.restDefault !== undefined && ' · 本场设为 ' + session.restDefault + ' 秒'}</span>
          {(session.restDefault !== undefined || session.nextRestSeconds !== undefined) &&
            <Button type="button" variant="ghost" disabled={pending} onClick={() => change({ type: 'plan' })}>后续恢复计划</Button>}
        </div>
        <FormError error={error} />
      </form>
    </Dialog>}
  </>
}
