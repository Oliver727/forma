import { Check, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { fatigueLabels, timeLabel } from '@/data/format'
import { newId, removeWalk, restWalk, saveWalk, saveWalkDefaults } from '@/data/records'
import type { Fatigue, Walk, WalkDefaults, WalkTarget } from '@/data/schema'
import { num, optionalNum, text, useAction } from '@/lib/forms'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { FatigueField, Field, FormError } from './ui/fields'

function TargetFields({ value, prefix = '', planned = false }: { value: WalkTarget; prefix?: string; planned?: boolean }) {
  return <div className="form-grid walk-fields">
    <Field label="速度（km/h）" name={prefix + 'speed'} type="number" min={0} max={30} step="any" required defaultValue={value.speedKph} />
    <Field label="坡度（%）" name={prefix + 'incline'} type="number" min={0} max={50} step="any" required defaultValue={value.inclinePercent} />
    <Field label={(planned ? '目标' : '实际') + '时长（分钟）'} name={prefix + 'minutes'} type="number" min={1 / 60} max={1440} step="any" required defaultValue={value.minutes} />
  </div>
}

function parseTarget(form: FormData, prefix = ''): WalkTarget {
  return { speedKph: num(form, prefix + 'speed'), inclinePercent: num(form, prefix + 'incline'), minutes: num(form, prefix + 'minutes') }
}

export function WalkSettings({ defaults, close }: { defaults: WalkDefaults; close: () => void }) {
  const { pending, error, run } = useAction()
  const groups = { standard: '常规训练日', lower: '下肢训练日', recovery: '恢复日 / 轻量有氧' } as const
  return <Dialog title="坡度走默认计划" description="按当日正式训练的类型生成目标。实际速度、坡度及时长可单独登记。" close={close} footer={
    <><Button variant="outline" onClick={close}>取消</Button><Button form="walk-defaults" type="submit" disabled={pending}>保存有氧计划</Button></>}>
    <form id="walk-defaults" className="record-form" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      void run(async () => { await saveWalkDefaults({ standard: parseTarget(form, 'standard'), lower: parseTarget(form, 'lower'), recovery: parseTarget(form, 'recovery') }); close() })
    }}>
      {(Object.keys(groups) as Array<keyof WalkDefaults>).map((key) => <fieldset key={key} className="form-section"><legend>{groups[key]}</legend><TargetFields value={defaults[key]} prefix={key} planned /></fieldset>)}
      <FormError error={error} />
    </form>
  </Dialog>
}

export function WalkDialog({ date, today, entries, target, rested, close }: {
  date: string; today: boolean; entries: Walk[]; target?: WalkTarget; rested: boolean; close: () => void
}) {
  const [editing, setEditing] = useState<Walk | null | undefined>(today && !entries.length ? null : undefined)
  const [confirm, setConfirm] = useState<string>()
  const [newWalkId] = useState(newId)
  const { pending, error, run } = useAction()
  const initial = editing ? { speedKph: editing.speedKph, inclinePercent: editing.inclinePercent, minutes: editing.durationSeconds / 60 } : target
  return <Dialog title="坡度走" description={date + (target ? ' · 计划 ' + target.minutes + ' 分钟 / ' + target.inclinePercent + '% / ' + target.speedKph + ' km/h' : '')} close={close}
    footer={confirm ? <><Button variant="outline" onClick={() => setConfirm(undefined)}>取消</Button>
      <Button disabled={pending} onClick={() => { void run(async () => { await removeWalk(confirm); setConfirm(undefined); setEditing(undefined) }) }}>确认删除</Button></>
      : <>{today && <Button variant="outline" disabled={pending} onClick={() => { void run(async () => { await restWalk(date, !rested, target); close() }) }}>{rested ? '取消有氧休息' : '跳过坡度走'}</Button>}
        {editing !== undefined && initial && <Button type="submit" form="walk-entry" disabled={pending}><Check size={17} />保存坡度走</Button>}
        {today && editing === undefined && <Button onClick={() => setEditing(null)}><Plus size={17} />登记一次</Button>}</>}>
    <div className="record-form">
      {confirm && <p className="form-error" role="status">确认删除这次坡度走记录？</p>}
      {rested && <p className="callout">当日已安排有氧休息。</p>}
      {entries.map((entry) => <div className="mini-record walk-record" key={entry.id}><span>{timeLabel(entry.at)}</span>
        <div><strong>{Math.round(entry.durationSeconds / 6) / 10} 分钟 · {entry.inclinePercent}% · {entry.speedKph} km/h</strong>
          <p>{entry.fatigue ? fatigueLabels[entry.fatigue] : '疲劳未登记'}{entry.heartRate ? ' · ' + entry.heartRate + ' bpm' : ''}{entry.note ? ' · ' + entry.note : ''}</p></div>
        <Button size="small" variant="ghost" onClick={() => setEditing(entry)}>修改</Button>
        <Button size="icon" variant="ghost" aria-label="删除坡度走记录" onClick={() => setConfirm(entry.id)}><Trash2 size={16} /></Button></div>)}
      {editing !== undefined && initial && <form id="walk-entry" key={editing?.id ?? 'new'} className="form-section" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const actual = parseTarget(form)
        const plan = editing?.target ?? target
        const fatigue = String(form.get('fatigue')) as Fatigue | ''
        void run(async () => {
          await saveWalk({
            id: editing?.id ?? newWalkId, localDate: date, at: editing?.at ?? Date.now(), target: plan,
            speedKph: actual.speedKph, inclinePercent: actual.inclinePercent, durationSeconds: Math.round(actual.minutes * 60),
            heartRate: optionalNum(form, 'heartRate'), fatigue: fatigue || undefined, note: text(form, 'note'),
          })
          close()
        })
      }}>
        <h3>{editing ? '修改登记' : '实际完成'}</h3>
        <TargetFields value={initial} />
        <div className="form-grid"><Field label="平均心率（选填）" name="heartRate" type="number" min={1} max={300} defaultValue={editing?.heartRate} /><FatigueField initial={editing ? editing.fatigue ?? '' : undefined} /></div>
        <label className="field"><span>训练备注</span><textarea name="note" defaultValue={editing?.note} maxLength={2000} /></label>
      </form>}
      {!entries.length && editing === undefined && <p className="field-hint">此日期暂无有氧记录。</p>}
      <FormError error={error} />
    </div>
  </Dialog>
}
