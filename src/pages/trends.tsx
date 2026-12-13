import { useMemo, useState } from 'react'
import { CalendarDays, Dumbbell, Mountain, Target } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FormError } from '@/components/ui/fields'
import { CardioTrends } from '@/components/trends/cardio-trends'
import { ChallengeTrends } from '@/components/trends/challenge-trends'
import { StrengthTrends } from '@/components/trends/strength-trends'
import { analysisRange, earliestDay, type DateRange, type RangePreset } from '@/data/analysis'
import type { Data } from '@/data/database'
import { localDay } from '@/data/schema'
import { text } from '@/lib/forms'

const tabs = [
  { id: 'strength', title: '力量训练', icon: Dumbbell },
  { id: 'challenge', title: '每日挑战', icon: Target },
  { id: 'cardio', title: '有氧运动', icon: Mountain },
] as const

const presets = [
  { id: 7, title: '最近7天' }, { id: 30, title: '最近30天' }, { id: 90, title: '最近90天' },
  { id: 180, title: '最近180天' }, { id: 'all', title: '全部时间' },
] as const

interface TrendsProps {
  data: Data
  today: string
  open: (id: string) => void
  selectDay: (date: string) => void
}

export default function Trends({ data, today, open, selectDay }: TrendsProps) {
  const [tab, setTab] = useState<typeof tabs[number]['id']>('strength')
  const [preset, setPreset] = useState<RangePreset>(30)
  const [custom, setCustom] = useState<DateRange>()
  const [editingRange, setEditingRange] = useState(false)
  const [dateError, setDateError] = useState('')
  const earliest = useMemo(() => earliestDay(data, today), [data, today])
  const range = analysisRange(preset, today, earliest, custom)

  return <div className="page-enter">
    <div className="page-heading"><div><h1>训练趋势<span className="heading-period">.</span></h1><p>回顾每一组实际训练、挑战成果和有氧记录。</p></div></div>
    <div className="analysis-flow">
      <div className="panel analysis-filters">
        <div className="analysis-range-head"><span><CalendarDays size={17} />时间范围</span><output aria-live="polite">{range.from} 至 {range.to}</output></div>
        <div className="segmented analysis-range-buttons" role="group" aria-label="趋势时间范围">
          {presets.map(({ id, title }) => <button type="button" key={id} aria-pressed={preset === id} onClick={() => {
            setPreset(id)
            setEditingRange(false)
            setDateError('')
          }}>{title}</button>)}
          <button type="button" aria-pressed={preset === 'custom'} aria-expanded={editingRange} aria-controls={editingRange ? 'custom-range' : undefined}
            onClick={() => { setEditingRange(!editingRange); setDateError('') }}>自定义日期</button>
        </div>
        {editingRange && <form className="analysis-custom" id="custom-range" onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          const from = text(form, 'from')
          const to = text(form, 'to')
          if (!localDay.safeParse(from).success || !localDay.safeParse(to).success || from > to || to > today) {
            setDateError('请选择有效日期。开始日期须早于或等于结束日期，结束日期最晚为今天。')
            return
          }
          setCustom({ from, to })
          setPreset('custom')
          setEditingRange(false)
          setDateError('')
        }}>
          <Field label="开始日期" type="date" name="from" max={today} required defaultValue={custom?.from ?? range.from} />
          <Field label="结束日期" type="date" name="to" max={today} required defaultValue={custom?.to ?? range.to} />
          <Button type="submit">应用日期范围</Button>
          <FormError error={dateError} />
        </form>}
      </div>
      <div className="analysis-tabs" role="group" aria-label="趋势分析类别">
        {tabs.map(({ id, title, icon: Icon }) =>
          <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={17} />{title}</button>)}
      </div>
      {tab === 'strength' && <StrengthTrends data={data} today={today} range={range} open={open} />}
      {tab === 'challenge' && <ChallengeTrends data={data} today={today} range={range} />}
      {tab === 'cardio' && <CardioTrends walks={data.walks} range={range} selectDay={selectDay} />}
    </div>
  </div>
}
