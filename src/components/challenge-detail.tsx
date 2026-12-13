import { Check, Clock3, HeartPulse, Pause, Play, RotateCcw, Settings2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Data } from '@/data/database'
import { challengeValue, clock, elapsedLabel, fatigueLabels, stageLabel, timeLabel, units } from '@/data/format'
import { changeStopwatch, challengeTimerId, timersFrom } from '@/data/activity-timers'
import { acceptProgression, correctChallengeLog, deleteChallengeLog, keepChallenge, newId, restChallenge, saveChallenge, saveChallengeLog } from '@/data/records'
import type { Challenge, ChallengeLog, Fatigue } from '@/data/schema'
import { progressionOffer } from '@/data/selectors'
import { elapsedSeconds } from '@/data/timekeeping'
import { num, useAction } from '@/lib/forms'
import { useClock } from '@/lib/training-data'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { FatigueField, Field, FormError } from './ui/fields'

export function ChallengeSettings({ item, reduce, close }: { item: Challenge; reduce?: boolean; close: () => void }) {
  const { pending, error, run } = useAction()
  return <Dialog title={(reduce ? '主动减量 · ' : '调整目标 · ') + item.name} description={reduce ? '确认后降低此动作的当前单组目标。阶段目标保留。' : '每项挑战的单组目标、阶段目标、间隔和每日计划组数独立设置。'}
    close={close} footer={<><Button variant="outline" onClick={close}>取消</Button><Button form="challenge-settings" type="submit" disabled={pending}>保存挑战设置</Button></>}>
    <form id="challenge-settings" className="record-form" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const config = reduce ? { ...item, target: num(form, 'target') } : { ...item, target: num(form, 'target'),
        milestoneMin: num(form, 'milestoneMin'), milestoneMax: num(form, 'milestoneMax'), step: num(form, 'step'),
        intervalHours: num(form, 'intervalHours'), plannedSets: num(form, 'plannedSets') }
      void run(async () => { await saveChallenge(config, reduce ? 'reduce' : 'manual'); close() })
    }}>
      <div className="form-grid">
        <Field label={'当前单组目标（' + units[item.unit] + '）'} name="target" type="number" min={1} max={reduce ? item.target - 1 : 86400} required defaultValue={reduce ? Math.max(1, item.target - item.step) : item.target} />
        {!reduce && <>
          <Field label="单次进阶幅度" name="step" type="number" min={1} max={86400} required defaultValue={item.step} />
          <Field label="阶段目标下限" name="milestoneMin" type="number" min={1} max={86400} required defaultValue={item.milestoneMin} />
          <Field label="阶段目标上限" name="milestoneMax" type="number" min={1} max={86400} required defaultValue={item.milestoneMax} />
          <Field label="建议间隔（小时）" name="intervalHours" type="number" min={0} max={168} step="any" required defaultValue={item.intervalHours} />
          <Field label="每日计划组数（0 为自由）" name="plannedSets" type="number" min={0} max={50} required defaultValue={item.plannedSets} />
        </>}
      </div><FormError error={error} />
    </form>
  </Dialog>
}

export function ChallengeDetail({ item, date, today, data, advise, close, configure }: {
  item: Challenge; date: string; today: boolean; data: Data; advise: boolean; close: () => void; configure: (reduce?: boolean) => void
}) {
  const stopwatchId = challengeTimerId(item.id)
  const timer = timersFrom(data.preferences).find(({ id }) => id === stopwatchId)
  const [duration, setDuration] = useState<string>()
  const [submissionId] = useState(newId)
  const [editing, setEditing] = useState<ChallengeLog>()
  const [deleting, setDeleting] = useState<ChallengeLog>()
  const { pending, error, run } = useAction()
  const running = timer?.runningSince !== undefined
  const now = useClock(today && running)
  const secs = elapsedSeconds(timer, now)
  const all = data.challengeLogs.filter(({ challengeId }) => challengeId === item.id).sort((a, b) => b.at - a.at)
  const logs = all.filter(({ localDate }) => localDate === date)
  const latest = all[0]
  const next = latest ? latest.at + item.intervalHours * 3600000 : undefined
  const history = data.progressions.filter(({ challengeId }) => challengeId === item.id).sort((a, b) => b.at - a.at)
  const offer = today ? progressionOffer(item, all, history) : undefined
  const rested = data.days.find((day) => day.date === date)?.challengeRest?.includes(item.id)
  const reason = { increase: '确认进阶', reduce: '主动减量', manual: '调整目标', maintain: '维持目标' }

  if (deleting) {
    return <Dialog title="删除挑战记录？" description={date + ' · ' + challengeValue(deleting) + '。已确认的进阶决定会保留。'} close={() => setDeleting(undefined)}
      footer={<><Button variant="outline" onClick={() => setDeleting(undefined)}>取消</Button><Button disabled={pending} onClick={() => {
        void run(async () => { await deleteChallengeLog(deleting.id); setDeleting(undefined) })
      }}>确认删除</Button></>}><FormError error={error} /></Dialog>
  }

  if (editing) {
    return <Dialog title="修改挑战记录" description={item.name + ' · ' + date + ' · ' + timeLabel(editing.at)} close={() => setEditing(undefined)}
      footer={<><Button variant="outline" onClick={() => setEditing(undefined)}>取消</Button><Button form="correct-challenge" type="submit" disabled={pending}>保存修改</Button></>}>
      <form id="correct-challenge" className="record-form" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        void run(async () => {
          await correctChallengeLog(editing.id, {
            value: num(form, 'value'), right: editing.unit === 'sides' ? num(form, 'right') : undefined,
            fatigue: (form.get('fatigue') || undefined) as Fatigue | undefined,
          })
          setEditing(undefined)
        })
      }}>
        <div className="form-grid">
          <Field label={editing.unit === 'seconds' ? '实际时长（秒）' : editing.unit === 'sides' ? '左侧实际次数' : '实际次数'}
            type="number" name="value" min={editing.unit === 'sides' ? 0 : 1} max={86400} required defaultValue={editing.value ?? ''} />
          {editing.unit === 'sides' && <Field label="右侧实际次数" type="number" name="right" min={0} max={86400} required defaultValue={editing.right} />}
          <FatigueField initial={editing.fatigue ?? ''} />
        </div>
        <FormError error={error} />
      </form>
    </Dialog>
  }

  return <Dialog title={item.name} description={item.english + ' · ' + date} close={close}
    footer={today && <><Button variant="ghost" onClick={() => configure()}><Settings2 size={16} />规则</Button>{item.target > 1 && <Button variant="ghost" onClick={() => configure(true)}>主动减量</Button>}
      <Button variant="outline" disabled={pending} onClick={() => { void run(() => restChallenge(date, item.id, !rested)) }}>{rested ? '取消休息' : '主动休息'}</Button>
      <Button form="challenge-log" type="submit" disabled={pending}><Check size={16} />保存这一组</Button></>}>
    <div className="record-form">
      <dl className="detail-list">
        <div><dt>单组目标 / 阶段目标</dt><dd>{item.target} {units[item.unit]} / {stageLabel(item)}</dd></div>
        <div><dt>当日登记</dt><dd>{logs.length} {item.plannedSets ? '/ ' + item.plannedSets : ''} 组{rested ? ' · 主动休息' : ''}</dd></div>
        {today && <><div><dt>距离上次</dt><dd>{latest ? elapsedLabel(now - latest.at) : '暂无记录'}</dd></div>
          <div><dt>下次建议</dt><dd>{next === undefined ? '可按恢复情况安排' : timeLabel(next, true) + (next <= now ? ' · 间隔已到' : '')}</dd></div></>}
      </dl>
      {today && advise && <p className="callout"><HeartPulse size={18} />今日计划有相近负荷，可以减量或休息。挑战仍独立登记。</p>}
      {today && item.target >= item.milestoneMin && <p className="callout"><Check size={17} />当前目标已进入阶段区间，可在规则中制定下一阶段计划。</p>}
      {offer && <div className="progress-offer">
        <p>最近一组轻松达到当前目标。下次可以尝试 {offer.to} {units[item.unit]}。</p>
        <div><Button size="small" variant="outline" disabled={pending} onClick={() => { void run(() => keepChallenge(item.id, offer.evidenceId)) }}>维持当前目标</Button>
          <Button size="small" disabled={pending} onClick={() => { void run(() => acceptProgression(item.id, offer.evidenceId)) }}>确认进阶</Button></div>
      </div>}
      {today && <form id="challenge-log" className="form-section" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        void run(async () => {
          await saveChallengeLog({ challengeId: item.id, localDate: date, value: num(form, 'value'), right: item.unit === 'sides' ? num(form, 'right') : undefined, fatigue: String(form.get('fatigue')) as Fatigue },
            { id: submissionId, stopwatch: Boolean(item.unit === 'seconds' && timer && (running || duration === undefined)) })
          close()
        })
      }}>
        <h3>登记一组</h3>
        {item.unit === 'seconds' && <div className="duration-timer"><Clock3 size={18} /><strong aria-label="挑战已计时长">{clock(secs)}</strong>
          <Button type="button" size="small" variant="outline" disabled={pending} onClick={() => { void run(async () => { await changeStopwatch(stopwatchId, 'toggle'); setDuration(undefined) }) }}>{running ? <Pause size={15} /> : <Play size={15} />}{running ? '停止并填入' : timer ? '继续计时' : '开始计时'}</Button>
          <Button type="button" size="icon" variant="ghost" aria-label="清零计时" disabled={pending || !timer} onClick={() => { void run(async () => { await changeStopwatch(stopwatchId, 'reset'); setDuration(undefined) }) }}><RotateCcw size={16} /></Button>
        </div>}
        <div className="form-grid">
          {item.unit === 'seconds' ? <Field label="实际时长（秒）" type="number" min={0} max={86400} name="value" required={!running} value={duration ?? (timer && !running ? String(secs) : '')} onChange={(event) => setDuration(event.target.value)} /> :
            <Field label={item.unit === 'sides' ? '左侧实际次数' : '实际次数'} type="number" min={item.unit === 'sides' ? 0 : 1} max={86400} name="value" required />}
          {item.unit === 'sides' && <Field label="右侧实际次数" type="number" min={0} max={86400} name="right" required />}
          <FatigueField />
        </div>
      </form>}
      <FormError error={error} />
      <div className="form-section"><h3>当日记录</h3>{!logs.length && <p className="field-hint">此日暂无训练组。</p>}
        {logs.map((log) => <div className="mini-record challenge-record" key={log.id}><span>{timeLabel(log.at)}</span><div><strong>{challengeValue(log)}</strong><p>{log.fatigue ? fatigueLabels[log.fatigue] : '疲劳未登记'}</p></div>
          <Button variant="ghost" size="small" onClick={() => setEditing(log)}>修改</Button><Button variant="ghost" size="icon" aria-label="删除挑战记录" onClick={() => setDeleting(log)}><Trash2 size={16} /></Button></div>)}</div>
      {history.length > 0 && <details className="previous-score"><summary>进阶历史 · {history.length} 次</summary>
        {history.map((item) => <div className="mini-record" key={item.id}><span>{item.localDate}</span><strong>{item.from === item.to ? item.to : item.from + ' → ' + item.to}</strong><span>{reason[item.reason]}</span></div>)}</details>}
    </div>
  </Dialog>
}
