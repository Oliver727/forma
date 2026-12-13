import { Activity } from 'lucide-react'
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ReactNode } from 'react'
import type { DateRange, TrendPoint } from '@/data/analysis'

const dayMs = 86400000
const palette = ['var(--analysis-main)', 'var(--analysis-secondary)', 'var(--analysis-third)']

export interface Series {
  key: string
  label: string
  step?: boolean
  dashed?: boolean
  bar?: boolean
}

function dayNumber(date: string) {
  return Date.parse(date + 'T00:00:00Z') / dayMs
}

export function measure(value: number | undefined, unit = '', decimals = 1) {
  return value === undefined ? '—' : value.toLocaleString('zh-CN', { maximumFractionDigits: decimals }) + (unit ? ' ' + unit : '')
}

export function Metrics({ items, label }: { items: { title: string; value: ReactNode; note?: string }[]; label: string }) {
  return <dl className="panel analysis-metrics" aria-label={label}>
    {items.map((item) => <div key={item.title}><dt>{item.title}</dt><dd className="analysis-number">{item.value}</dd>{item.note && <dd className="analysis-note">{item.note}</dd>}</div>)}
  </dl>
}

export function EmptyChart({ children }: { children?: ReactNode }) {
  return <div className="empty-data analysis-empty"><span className="icon-well"><Activity size={22} aria-hidden /></span><strong>此范围暂无数据</strong>
    <p>{children ?? '在今日页面登记并保存一条对应训练，或选择包含训练记录的日期。'}</p><a href="#today">前往今日训练</a></div>
}

interface AnalysisChartProps {
  title: string
  description?: string
  points: TrendPoint[]
  range: DateRange
  series: Series[]
  unit?: string
  decimals?: number
  control?: ReactNode
  tableDate?: string
}

export function AnalysisChart({ title, description, points, range, series, unit, decimals = 1, control, tableDate = '日期' }: AnalysisChartProps) {
  const data = points.map(({ date, values }) => ({ x: dayNumber(date), date, ...values }))
  const from = Math.min(dayNumber(range.from), data[0]?.x ?? Infinity)
  const to = dayNumber(range.to)
  const hasValues = points.some(({ values }) => series.some(({ key }) => values[key] !== undefined))
  const crossesYear = range.from.slice(0, 4) !== range.to.slice(0, 4)
  const padding = series.some((item) => item.bar) ? Math.max(0.5, (to - from) / 45) : from === to ? 0.5 : 0
  const domain = [from - padding, to + padding]
  const count = Math.min(5, Math.max(1, to - from + 1))
  const ticks = Array.from({ length: count }, (_, index) => count === 1 ? from : Math.round(from + (to - from) * index / (count - 1)))

  return <section className="panel chart-panel analysis-chart" aria-label={title}>
    <div className="panel-top"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{control}</div>
    {hasValues ? <>
      {series.length > 1 && <ul className="analysis-legend">{series.map((item, index) =>
        <li key={item.key}><i style={{ borderColor: palette[index], borderTopStyle: item.dashed ? 'dashed' : 'solid' }} />{item.label}</li>)}</ul>}
      <div className="chart-frame analysis-chart-frame" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 700, height: 220 }}>
          <ComposedChart data={data} margin={{ top: 13, right: 13, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5" />
            <XAxis type="number" dataKey="x" domain={domain} ticks={ticks} axisLine={false} tickLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 12 }} tickMargin={10}
              tickFormatter={(value: number) => {
                const date = new Date(value * dayMs)
                return (crossesYear ? String(date.getUTCFullYear()).slice(-2) + '/' : '') + (date.getUTCMonth() + 1) + '/' + date.getUTCDate()
              }} />
            <YAxis width={47} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} allowDecimals={decimals > 0} />
            <Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--line-strong)', borderRadius: 10, fontSize: 13, padding: '8px 12px' }}
              labelStyle={{ color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }}
              labelFormatter={(value) => typeof value === 'number' ? new Date(value * dayMs).toISOString().slice(0, 10) : value}
              formatter={(value) => measure(typeof value === 'number' ? value : undefined, unit, decimals)} />
            {series.map((item, index) => item.bar ? <Bar key={item.key} name={item.label} dataKey={item.key} fill={palette[index]}
              maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} /> : <Area key={item.key} name={item.label} type={item.step ? 'stepAfter' : 'linear'} dataKey={item.key}
              stroke={palette[index]} fill={series.length === 1 && !item.dashed ? 'var(--accent-soft)' : 'transparent'} strokeWidth={2.25}
              strokeDasharray={item.dashed ? '6 4' : undefined} connectNulls
              dot={!item.dashed && points.length <= 45 ? { r: 2.5, fill: palette[index], stroke: 'var(--surface)' } : false}
              isAnimationActive={false} />)}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details className="analysis-data">
        <summary>查看图表数据</summary>
        <div className="analysis-table-scroll" tabIndex={0} role="region" aria-label={title + '数据表'}>
          <table className="analysis-table">
            <thead><tr><th scope="col">{tableDate}</th>{series.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}</tr></thead>
            <tbody>{points.map(({ date, values }) => <tr key={date}><th scope="row">{date}</th>{series.map(({ key }) =>
              <td key={key}>{measure(values[key], unit, decimals)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </> : <EmptyChart />}
  </section>
}
