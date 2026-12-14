import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Field, FormError } from '@/components/ui/fields'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { restPresets, suggestedRest } from '@/data/defaults'
import { loads, weekdays } from '@/data/format'
import { newId, savePlan } from '@/data/records'
import { snapshot } from '@/data/selectors'
import type { Exercise, LoadArea, Movement, Plan } from '@/data/schema'
import { useAction } from '@/lib/forms'

type Row = { exercise: Exercise; movement: Movement }
const weekOrder = [1, 2, 3, 4, 5, 6, 0]

function newRow(movement?: Movement): Row {
  const item = movement ?? { id: newId(), name: '', english: '', difficulty: '' }
  return { movement: item, exercise: { id: newId(), movementId: item.id, sets: 3, unit: 'reps',
    min: 8, max: 12, weightKg: 0, restSeconds: suggestedRest.get(item.id) ?? 120, unilateral: false, superset: '', note: '' } }
}

export function PlanEditor({ plan, library, close }: { plan: Plan; library: Movement[]; close: () => void }) {
  const [draft, setDraft] = useState(plan)
  const [rows, setRows] = useState(() => snapshot(plan, library).exercises)
  const [selected, setSelected] = useState('')
  const [expanded, setExpanded] = useState<string>()
  const { run, pending, error } = useAction()

  function changeRow(id: string, change: (row: Row) => Row) {
    setRows((current) => current.map((row) => row.exercise.id === id ? change(row) : row))
  }

  function moveRow(index: number, direction: number) {
    setRows((current) => {
      const next = [...current]
      const from = next[index]
      const to = next[index + direction]
      if (from && to) {
        next[index] = to
        next[index + direction] = from
      }
      return next
    })
  }

  function add() {
    const row = newRow(library.find(({ id }) => id === selected))
    setRows((current) => [...current, row])
    setExpanded(row.exercise.id)
  }

  function submit() {
    const updatedLibrary = new Map(rows.map(({ movement }) => [movement.id, movement]))
    void run(async () => {
      await savePlan({ ...draft, exercises: rows.map(({ exercise }) => exercise) }, [...updatedLibrary.values()])
      close()
    })
  }

  return (
    <Dialog title={'编辑 ' + plan.name} description="保存后用于新的训练会话。日期可在今日页单独调整。" close={close}
      footer={<><Button variant="outline" onClick={close}>取消</Button><Button form="plan-edit" type="submit" disabled={pending}>保存计划</Button></>}>
      <form id="plan-edit" className="record-form" onSubmit={(event) => { event.preventDefault(); submit() }}>
        <div className="form-grid">
          <Field label="计划名称" required maxLength={100} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          <Field label="英文名称" required maxLength={100} value={draft.english} onChange={(event) => setDraft({ ...draft, english: event.target.value })} />
        </div>
        <fieldset className="form-checks"><legend>每周训练日期</legend>
          {weekOrder.map((day) => <label key={day}><input type="checkbox" checked={draft.days.includes(day)} onChange={(event) =>
            setDraft({ ...draft, days: event.target.checked ? [...draft.days, day] : draft.days.filter((value) => value !== day) })} />{weekdays[day]}</label>)}
        </fieldset>
        <p className="field-hint">选择其他计划已使用的星期时，该星期会改为此计划。</p>
        <fieldset className="form-checks"><legend>关联负荷</legend>
          {(Object.entries(loads) as [LoadArea, string][]).map(([area, label]) => <label key={area}><input type="checkbox" checked={draft.loadAreas.includes(area)}
            onChange={(event) => setDraft({ ...draft, loadAreas: event.target.checked ? [...draft.loadAreas, area] : draft.loadAreas.filter((value) => value !== area) })} />{label}</label>)}
        </fieldset>
        <label className="field"><span>计划类型</span><select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as Plan['type'] })}>
          <option value="strength">力量训练</option><option value="mobility">活动度训练</option><option value="rest">恢复日</option>
        </select></label>
        <div className="form-section"><h3>动作顺序与目标</h3>
          {rows.map(({ exercise, movement }, index) => {
            function updateExercise(change: Partial<Exercise>) {
              changeRow(exercise.id, (row) => ({ ...row, exercise: { ...row.exercise, ...change } }))
            }
            function updateMovement(change: Partial<Movement>) {
              setRows((current) => current.map((row) => row.movement.id === movement.id ? { ...row, movement: { ...row.movement, ...change } } : row))
            }
            return (
              <div className="editor-row" key={exercise.id}>
                <div className="editor-row-title">
                  <button type="button" aria-expanded={expanded === exercise.id} onClick={() => setExpanded(expanded === exercise.id ? undefined : exercise.id)}>{index + 1}. {movement.name || '新动作'}</button>
                  <Button type="button" size="icon" variant="ghost" disabled={!index} aria-label={'上移 ' + movement.name} onClick={() => moveRow(index, -1)}><ArrowUp size={16} /></Button>
                  <Button type="button" size="icon" variant="ghost" disabled={index === rows.length - 1} aria-label={'下移 ' + movement.name} onClick={() => moveRow(index, 1)}><ArrowDown size={16} /></Button>
                  <Button type="button" size="icon" variant="ghost" aria-label={'移除 ' + movement.name} onClick={() => setRows(rows.filter((row) => row.exercise.id !== exercise.id))}><Trash2 size={16} /></Button>
                </div>
                {expanded === exercise.id && <div className="form-grid editor-fields">
                  <Field label="动作中文名" value={movement.name} maxLength={100} onChange={(event) => updateMovement({ name: event.target.value })} />
                  <Field label="动作英文名" value={movement.english} maxLength={100} onChange={(event) => updateMovement({ english: event.target.value })} />
                  <Field label="计划组数" type="number" min={1} max={50} value={exercise.sets} onChange={(event) => updateExercise({ sets: Number(event.target.value) })} />
                  <label className="field"><span>登记方式</span><select value={exercise.unit} onChange={(event) => {
                    const unit = event.target.value as Exercise['unit']
                    updateExercise({ unit, unilateral: unit === 'sides' || exercise.unilateral })
                  }}><option value="reps">次数</option><option value="sides">单侧次数</option><option value="seconds">持续时间（秒）</option></select></label>
                  <Field label="目标下限（可留空）" type="number" min={1} value={exercise.min ?? ''} onChange={(event) => updateExercise({ min: event.target.value ? Number(event.target.value) : null })} />
                  <Field label="目标上限（可留空）" type="number" min={1} value={exercise.max ?? ''} onChange={(event) => updateExercise({ max: event.target.value ? Number(event.target.value) : null })} />
                  <Field label="计划重量（kg）" type="number" min={0} max={1000} step="any" value={exercise.weightKg} onChange={(event) => updateExercise({ weightKg: Number(event.target.value) })} />
                  <Field label="组间休息（秒）" type="number" inputMode="numeric" min={0} max={3600} value={exercise.restSeconds} onChange={(event) => updateExercise({ restSeconds: Number(event.target.value) })} />
                  <div className="rest-presets span-all" role="group" aria-label="常用休息时长">{restPresets.map(seconds =>
                    <Button key={seconds} type="button" variant="ghost" aria-pressed={exercise.restSeconds === seconds}
                      onClick={() => updateExercise({ restSeconds: seconds })}>{seconds} 秒</Button>)}</div>
                  {exercise.superset && <p className="field-hint span-all">同编号的动作完成一轮后，按该轮最后一个动作的秒数休息。</p>}
                  <Field label="超级组编号" value={exercise.superset} maxLength={32} placeholder="留空为普通组" onChange={(event) => updateExercise({ superset: event.target.value })} />
                  <Field label="动作难度 / 变式" value={movement.difficulty} maxLength={100} onChange={(event) => updateMovement({ difficulty: event.target.value })} />
                  <label className="field span-all"><span>动作备注</span><textarea value={exercise.note} maxLength={2000} onChange={(event) => updateExercise({ note: event.target.value })} /></label>
                  <label className="check-line span-all"><input type="checkbox" checked={exercise.unilateral} disabled={exercise.unit === 'sides'} onChange={(event) => updateExercise({ unilateral: event.target.checked })} />左右侧分别登记</label>
                </div>}
              </div>
            )
          })}
          <div className="editor-add"><label className="field"><span>从动作库添加</span>
            <select value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">新建动作</option>
              {library.map((movement) => <option key={movement.id} value={movement.id}>{movement.name} / {movement.english}</option>)}
            </select></label><Button type="button" variant="outline" onClick={add}><Plus size={17} />添加动作</Button></div>
        </div>
        <FormError error={error} />
      </form>
    </Dialog>
  )
}
