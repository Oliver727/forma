import type { ComponentProps } from 'react'
import { fatigueLabels } from '@/data/format'
import type { Fatigue } from '@/data/schema'

export function Field({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return <label className="field"><span>{label}</span><input {...props} /></label>
}

export function FatigueField({ initial = 'moderate' }: { initial?: Fatigue | '' }) {
  return <label className="field"><span>主观疲劳</span><select name="fatigue" defaultValue={initial}>
    {initial === '' && <option value="">未登记</option>}
    {Object.entries(fatigueLabels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select></label>
}

export function FormError({ error }: { error: string }) {
  return error ? <p role="alert" className="form-error">{error}</p> : null
}
