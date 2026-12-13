import { ArrowLeft, ArrowRight, Check, ChevronDown, Minus, Minimize2, Pause, Play, Plus, Timer, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, FormError } from '@/components/ui/fields'
import type { Data } from '@/data/database'
import { changeStopwatch, setTimerId, timersFrom } from '@/data/activity-timers'
import { clock, remaining, setTarget, sides } from '@/data/format'
import { addSet, deleteSet, finishSession, removeSession, saveSet, sessionSeconds, setRest, toggleSession } from '@/data/records'
import type { Exercise, Session, Stopwatch, StrengthSet } from '@/data/schema'
import { elapsedSeconds } from '@/data/timekeeping'
import { errorMessage, optionalNum, text, useAction } from '@/lib/forms'
import { useClock } from '@/lib/training-data'

function setSummary(set: StrengthSet) {
  return [set.reps === undefined ? '' : set.reps + ' 次', set.seconds === undefined ? '' : set.seconds + ' 秒',
    set.weightKg ? set.weightKg + ' kg' : set.weightKg === 0 ? '自重' : '', set.rir === undefined ? '' : 'RIR ' + set.rir].filter(Boolean).join(' · ')
}

function nextSet(session: Session, sets: StrengthSet[]) {
  const visited = new Set<string>()
  for (const { exercise } of session.plan.exercises) {
    if (visited.has(exercise.id)) continue
    const ids = exercise.superset
      ? session.plan.exercises.filter((item) => item.exercise.superset === exercise.superset).map((item) => item.exercise.id)
      : [exercise.id]
    ids.forEach((id) => visited.add(id))
    const pending = sets.filter((set) => ids.includes(set.exerciseId) && set.completedAt === undefined)
      .sort((a, b) => a.round - b.round || ids.indexOf(a.exerciseId) - ids.indexOf(b.exerciseId) || a.side.localeCompare(b.side))
    const first = pending[0]
    if (first) return { set: first, name: session.plan.exercises.find((item) => item.exercise.id === first.exerciseId)?.movement.name ?? '' }
  }
}

const numericFields = { reps: 86400, seconds: 86400, weightKg: 1000, rir: 100 }
type SetField = keyof typeof numericFields | 'note'

interface SetRowProps {
  item: StrengthSet
  session: Session
  exercise: Exercise
  suggested: boolean
  previousWeight?: number
  timer?: Stopwatch
  now: number
  savedPreviously?: boolean
  onRemove: () => void
  onCompleted: () => void
}

function SetRow({ item, session, exercise, suggested, previousWeight, timer, now, savedPreviously, onRemove, onCompleted }: SetRowProps) {
  const [edit, setEdit] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const formElement = useRef<HTMLFormElement>(null)
  const { pending, error, run, setError } = useAction()
  const recorded = item.completedAt !== undefined
  const historical = session.status === 'completed'
  const title = '第 ' + item.round + ' 组' + (item.side === 'both' ? '' : ' · ' + sides[item.side])
  const timed = elapsedSeconds(timer, now)
  const timing = timer?.runningSince !== undefined

  async function fill(values: Partial<Pick<StrengthSet, 'reps' | 'seconds' | 'weightKg'>>) {
    for (const [key, value] of Object.entries(values)) {
      const input = formElement.current?.elements.namedItem(key)
      if (input instanceof HTMLInputElement) input.value = value === undefined ? '' : String(value)
    }
    await saveSet(item.id, values, 'draft')
  }

  function adjust(key: 'reps' | 'weightKg', amount: number) {
    const input = formElement.current?.elements.namedItem(key)
    if (!(input instanceof HTMLInputElement)) return
    const current = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : 0
    const value = Math.max(0, Math.min(numericFields[key], Math.round((current + amount) * 100) / 100))
    void run(() => fill({ [key]: value }))
  }

  if (recorded && !edit) return (
    <div className="set-summary" id={'set-' + item.id}>
      <span className="set-check"><Check size={16} /></span><div><strong>{title}</strong><p>{setSummary(item)}{item.note && ' · ' + item.note}</p></div>
      <Button variant="ghost" size="small" onClick={() => setEdit(true)}>修改</Button>
      <Button variant="ghost" size="icon" aria-label={'删除' + title} onClick={onRemove}><Trash2 size={16} /></Button>
    </div>
  )

  if (historical && !recorded) return null
  if (!recorded && !suggested && !expanded && !timer) return <div className="set-summary set-collapsed" id={'set-' + item.id}>
    <span className="set-check empty-check" /><div><strong>{title}</strong><p>{item.reps || item.seconds || item.note ? '草稿已保存' : '待登记'}</p></div>
    <div className="set-shortcuts">
      {exercise.unit === 'seconds' && <Button type="button" variant="outline" size="small" disabled={pending || session.status !== 'active'} onClick={() => {
        void run(async () => { await changeStopwatch(setTimerId(item.id), 'start'); setExpanded(true) })
      }}><Timer size={15} />开始动作计时</Button>}
      <Button variant="outline" size="small" onClick={() => setExpanded(true)}>登记</Button>
    </div>
    <Button variant="ghost" size="icon" aria-label={'删除' + title} onClick={onRemove}><Trash2 size={16} /></Button>
  </div>
  return (
    <form ref={formElement} id={'set-' + item.id} className={'set-entry' + (suggested ? ' set-suggested' : '')}
      onChange={(event) => {
        if (recorded) return
        const element = event.target
        if (!(element instanceof HTMLInputElement) || !element.validity.valid) return
        const key = element.name as SetField
        if (key !== 'note' && !(key in numericFields)) return
        const value = key === 'note' ? element.value : element.value === '' ? undefined : element.valueAsNumber
        void saveSet(item.id, { [key]: value }, 'draft').catch((cause: unknown) => setError(errorMessage(cause)))
      }}
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const seconds = optionalNum(form, 'seconds')
        void run(async () => {
          await saveSet(item.id, {
            reps: optionalNum(form, 'reps'), seconds,
            weightKg: optionalNum(form, 'weightKg'), rir: optionalNum(form, 'rir'), note: text(form, 'note'),
          }, recorded ? 'correct' : 'complete', Boolean(timer && (timing || seconds === undefined)))
          setEdit(false)
          if (!recorded) onCompleted()
        })
      }}>
      <div className="set-entry-heading"><strong>{title}</strong>{suggested && !edit && <span className="state-tag state-reduce">当前训练组</span>}
        {suggested && savedPreviously && <span role="status" className="saved-flash"><Check size={14} />上一组已登记</span>}
        <Button type="button" variant="ghost" size="icon" aria-label={'删除' + title} onClick={onRemove}><Trash2 size={16} /></Button></div>
      {!recorded && <div className="set-shortcuts">
        <Button type="button" variant="outline" size="small" disabled={pending} onClick={() => {
          const target = exercise.min ?? undefined
          const amount = target === undefined ? {} : exercise.unit === 'seconds' ? { seconds: target } : { reps: target }
          void run(() => fill({ weightKg: exercise.weightKg, ...amount }))
        }}>采用计划目标</Button>
        {previousWeight !== undefined && <Button type="button" variant="outline" size="small" disabled={pending} onClick={() => { void run(() => fill({ weightKg: previousWeight })) }}>采用上次重量</Button>}
        {exercise.unit === 'seconds' && <><Button type="button" variant="outline" size="small" disabled={pending || session.status !== 'active'} onClick={() => {
          void run(async () => {
            const state = await changeStopwatch(setTimerId(item.id), 'toggle')
            if (state && state.runningSince === undefined) await fill({ seconds: elapsedSeconds(state, Date.now()) })
          })
        }}><Timer size={15} />{timing ? '暂停动作计时' : timer ? '继续动作计时' : '开始动作计时'}</Button>
          {timer && <strong aria-label="动作已计时长">{clock(timed)}</strong>}</>}
      </div>}
      <div className="set-grid">
        <div className="step-field"><span>实际次数</span><div className="step-input">
          <Button type="button" variant="ghost" size="icon" aria-label="减少次数 1 次" disabled={pending} onClick={() => adjust('reps', -1)}><Minus size={17} /></Button>
          <input aria-label="实际次数" name="reps" type="number" min={0} max={numericFields.reps} inputMode="numeric" defaultValue={item.reps} placeholder="—" />
          <Button type="button" variant="ghost" size="icon" aria-label="增加次数 1 次" disabled={pending} onClick={() => adjust('reps', 1)}><Plus size={17} /></Button>
        </div></div>
        <div className="step-field"><span>实际重量（kg）</span><div className="step-input">
          <Button type="button" variant="ghost" size="icon" aria-label="减少负重 0.5 kg" disabled={pending} onClick={() => adjust('weightKg', -.5)}><Minus size={17} /></Button>
          <input aria-label="实际重量（kg）" name="weightKg" type="number" min={0} max={numericFields.weightKg} step="any" inputMode="decimal" defaultValue={item.weightKg} placeholder="—" />
          <Button type="button" variant="ghost" size="icon" aria-label="增加负重 0.5 kg" disabled={pending} onClick={() => adjust('weightKg', .5)}><Plus size={17} /></Button>
        </div></div>
        <Field label="实际时长（秒）" name="seconds" type="number" min={0} max={numericFields.seconds} inputMode="numeric" defaultValue={item.seconds ?? (timer && !timing ? timed : undefined)} placeholder="—" />
        <Field label="RIR" name="rir" type="number" min={0} max={numericFields.rir} inputMode="numeric" defaultValue={item.rir} placeholder="—" />
      </div>
      <div className="set-bottom">
        <Field label="本组备注" name="note" defaultValue={item.note} maxLength={2000} placeholder="选填" />
        {edit && <Button type="button" variant="ghost" onClick={() => setEdit(false)}>取消</Button>}
        <Button type="submit" disabled={pending || (!recorded && session.status !== 'active')}><Check size={16} />{recorded ? '保存修改' : '完成此组'}</Button>
      </div>
      <FormError error={error} />
    </form>
  )
}

function lastPerformance(data: Data, session: Session, movementId: string) {
  const sessions = data.sessions.filter((item) => item.status === 'completed' && item.id !== session.id && item.startedAt < session.startedAt)
    .sort((a, b) => b.startedAt - a.startedAt)
  for (const previous of sessions) {
    const ids = previous.plan.exercises.filter(({ movement }) => movement.id === movementId).map(({ exercise }) => exercise.id)
    const results = data.sets.filter((item) => item.sessionId === previous.id && item.completedAt !== undefined && ids.includes(item.exerciseId))
      .sort((a, b) => a.round - b.round || a.side.localeCompare(b.side))
    if (results.length) return { date: previous.localDate, results }
  }
}

export function SessionPage({ session, data, back, editPlan }: { session: Session; data: Data; back: () => void; editPlan: () => void }) {
  const [confirm, setConfirm] = useState<{ setId?: string }>()
  const [compactRest, setCompactRest] = useState(false)
  const [recentlySaved, setRecentlySaved] = useState<string>()
  const lastScrolled = useRef<string | undefined>(undefined)
  const { run, error, pending } = useAction()
  const now = useClock(session.status === 'active')
  const rows = data.sets.filter(({ sessionId }) => sessionId === session.id)
  const completedRows = rows.filter(({ completedAt }) => completedAt !== undefined)
  const recorded = completedRows.length
  const finished = session.status === 'completed'
  const next = !finished ? nextSet(session, rows) : undefined
  const nextId = next?.set.id
  const committed = completedRows.some(({ id }) => id === recentlySaved)
  const restRemaining = session.rest ? remaining(session.rest, now) : 0
  const stopwatches = timersFrom(data.preferences)
  const sessionExercises = new Map(session.plan.exercises.map(({ exercise }) => [exercise.id, exercise]))
  const trainingVolume = completedRows.reduce((sum, row) => row.seconds && sessionExercises.get(row.exerciseId)?.unit === 'seconds'
    ? sum : sum + (row.reps ?? 0) * (row.weightKg ?? 0), 0)

  useEffect(() => {
    if (!recentlySaved || !committed || !nextId || lastScrolled.current === recentlySaved) return
    lastScrolled.current = recentlySaved
    document.getElementById('set-' + nextId)?.scrollIntoView({ block: 'center' })
  }, [committed, nextId, recentlySaved])

  return (
    <div className="page-enter">
      <Button variant="ghost" onClick={back} className="back-button"><ArrowLeft size={17} />返回{finished ? '历史' : '训练计划'}</Button>
      <div className="page-heading session-heading"><div><div className="date-line">{session.localDate} · {session.plan.english}</div><h1>{session.plan.name}<span className="heading-period">.</span></h1></div>
        <span className={'state-tag ' + (finished ? 'state-done' : session.status === 'paused' ? 'state-rest' : '')}>{finished ? '已保存' : session.status === 'paused' ? '已暂停' : '训练中'}</span></div>
      <div className="panel session-toolbar">
        <div className="session-indicator"><span>训练时长</span><strong>{clock(sessionSeconds(session, now))}</strong></div>
        <div className="session-indicator"><span>实际登记</span><strong>{recorded}<small> / {rows.length} 组</small></strong></div>
        {!finished && <Button variant="outline" onClick={() => { void run(() => toggleSession(session.id)) }}>
          {session.status === 'paused' ? <Play size={16} /> : <Pause size={16} />}{session.status === 'paused' ? '恢复会话' : '暂停会话'}
        </Button>}
        <div className="session-cta">
          {finished ? <Button variant="outline" onClick={editPlan}>调整后续计划</Button> :
            <Button disabled={pending || !recorded} onClick={() => { void run(async () => { await finishSession(session.id); window.scrollTo({ top: 0 }) }) }}><Check size={17} />结束并保存训练</Button>}
        </div>
      </div>
      {finished && <section className="panel session-result" aria-label="训练完成总结">
        <div className="panel-top"><div><h2>训练完成总结</h2><p>{session.localDate} · 已保存到本地历史</p></div><span className="icon-well recovery-icon"><Check size={19} /></span></div>
        <div className="result-metrics">
          <div><span>已完成动作</span><strong>{new Set(completedRows.map(({ exerciseId }) => exerciseId)).size} <small>项</small></strong></div>
          <div><span>已完成训练组</span><strong>{recorded} <small>组</small></strong></div>
          <div><span>外加负重容量</span><strong>{trainingVolume.toLocaleString('zh-CN', { maximumFractionDigits: 1 })} <small>kg·次</small></strong></div>
        </div>
      </section>}
      {!finished && compactRest && <Button variant="outline" className="rest-float" onClick={() => setCompactRest(false)} aria-label="展开组间休息计时器"><Timer size={17} /><span>组间休息</span><strong aria-label="剩余休息时间">{clock(restRemaining)}</strong></Button>}
      {!finished && !compactRest && <section className="panel rest-timer" aria-label="组间休息">
        <div className="icon-heading"><span className="icon-well"><Timer size={18} /></span><div><h2>组间休息</h2><p>{restRemaining ? session.rest?.deadline ? '计时中' : '计时已暂停' : '完成一组后开始计时'}</p></div></div>
        <strong className="timer-number" aria-label="剩余休息时间">{clock(restRemaining)}</strong>
        <div className="timer-controls">
          <Button size="icon" variant="ghost" aria-label="最小化组间休息计时器" onClick={() => setCompactRest(true)}><Minimize2 size={16} /></Button>
          {restRemaining > 0 && <><Button size="small" variant="outline" disabled={session.status === 'paused'} onClick={() => { void run(() => setRest(session.id, session.rest?.deadline ? 'pause' : 'resume')) }}>{session.rest?.deadline ? '暂停计时' : '继续计时'}</Button>
            <Button size="small" variant="ghost" onClick={() => { void run(() => setRest(session.id, 'skip')) }}>跳过休息</Button></>}
          <form onSubmit={(event) => {
            event.preventDefault()
            const seconds = optionalNum(new FormData(event.currentTarget), 'rest')
            if (seconds !== undefined) void run(() => setRest(session.id, 'set', seconds))
          }}><Field label="休息秒数" name="rest" type="number" min={0} max={3600} required defaultValue={session.restDefault ?? 90} /><Button type="submit" size="small" variant="outline">应用时长</Button></form>
        </div>
      </section>}
      <FormError error={error} />
      {next && <a className="next-set" href={'#set-' + next.set.id} onClick={(event) => {
        event.preventDefault()
        const element = document.getElementById('set-' + next.set.id)
        element?.scrollIntoView({ block: 'center' })
        element?.querySelector('input')?.focus({ preventScroll: true })
      }}>前往下一组：{next.name} · 第 {next.set.round} 组{next.set.side !== 'both' ? ' · ' + sides[next.set.side] : ''}<ArrowRight size={17} /></a>}
      <div className="session-list">
        {session.plan.exercises.map(({ exercise, movement }) => {
          const ownSets = rows.filter((item) => item.exerciseId === exercise.id).sort((a, b) => a.round - b.round || a.side.localeCompare(b.side))
          const previous = lastPerformance(data, session, movement.id)
          return (
            <section className={'panel session-exercise' + (next?.set.exerciseId === exercise.id ? ' session-exercise-current' : '')} key={exercise.id}>
              <div className="panel-top"><div><h2>{movement.name}</h2><p>{movement.english}</p></div>
                <div className="session-tags">{next?.set.exerciseId === exercise.id && <span className="state-tag state-reduce">当前动作</span>}{exercise.superset && <span className="state-tag state-rest">超级组 {exercise.superset}</span>}{exercise.unilateral && <span className="state-tag">左右侧</span>}</div></div>
              <p className="exercise-target">计划 {exercise.sets} 组{exercise.unilateral ? '/侧' : ''} · {setTarget(exercise)} · {exercise.weightKg ? exercise.weightKg + ' kg' : '自重'}</p>
              {(exercise.note || movement.difficulty) && <p className="field-hint">{[movement.difficulty, exercise.note].filter(Boolean).join(' · ')}</p>}
              {previous ? <details className="previous-score"><summary><span>上一次成绩 · {previous.date}<small>{setSummary(previous.results[0]!)}</small></span><ChevronDown size={15} /></summary>
                {previous.results.map((item) => <p key={item.id}>第 {item.round} 组{item.side !== 'both' ? ' · ' + sides[item.side] : ''} · {setSummary(item)}</p>)}</details>
                : <p className="field-hint">暂无上一次训练成绩</p>}
              {finished && !ownSets.some(({ completedAt }) => completedAt !== undefined) && <p className="field-hint">本次未登记此动作</p>}
              {ownSets.map((item) => <SetRow key={item.id} item={item} session={session} exercise={exercise} suggested={item.id === nextId} now={now} savedPreviously={committed}
                previousWeight={previous?.results.find((result) => result.round === item.round && result.side === item.side && result.weightKg !== undefined)?.weightKg
                  ?? previous?.results.find((result) => result.side === item.side && result.weightKg !== undefined)?.weightKg}
                timer={stopwatches.find(({ id }) => id === setTimerId(item.id))} onCompleted={() => setRecentlySaved(item.id)}
                onRemove={() => item.completedAt === undefined ? void run(() => deleteSet(item.id)) : setConfirm({ setId: item.id })} />)}
              {!finished && <Button variant="ghost" className="text-action" onClick={() => { void run(() => addSet(session.id, exercise.id)) }}><Plus size={17} />添加训练组</Button>}
            </section>
          )
        })}
      </div>
      <Button variant="ghost" className="danger-action" onClick={() => setConfirm({})}><Trash2 size={16} />{finished ? '删除本次训练记录' : '放弃本次训练'}</Button>
      {confirm && <Dialog title={confirm.setId ? '删除这一组？' : '删除本次训练？'} description="确认后会移除此设备上的对应登记。" close={() => setConfirm(undefined)}
        footer={<><Button variant="outline" onClick={() => setConfirm(undefined)}>取消</Button><Button onClick={() => { void run(async () => {
          const { setId } = confirm
          setConfirm(undefined)
          if (setId) await deleteSet(setId)
          else { await removeSession(session.id); back() }
        }) }}>确认删除</Button></>} />}
    </div>
  )
}
