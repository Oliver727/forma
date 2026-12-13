import { useState } from 'react'
import { Activity, ArrowRight, Dumbbell, Mountain, Target } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import type { Data } from '@/data/database'
import { dateKey, fromDateKey, units } from '@/data/format'

const metrics = {
  volume: { label: '每周外加负重', unit: 'kg', icon: Dumbbell },
  cardio: { label: '有氧时长', unit: '分钟', icon: Mountain },
  challenge: { label: '动作能力', unit: '', icon: Activity },
  goals: { label: '阶段目标达成', unit: '项', icon: Target },
}
type Metric = keyof typeof metrics
const metricKeys = Object.keys(metrics) as Metric[]

function weeks(today: string, count: number) {
  const end = fromDateKey(today)
  const monday = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (end.getDay() + 6) % 7, 12)
  return Array.from({ length: count }, (_, index) => {
    const offset = (index + 1 - count) * 7
    const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset, 12)
    const next = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7, 12)
    return { from: dateKey(start), next: dateKey(next), label: (start.getMonth() + 1) + '/' + start.getDate() }
  })
}

function achieved(value: number, right?: number) {
  return right === undefined ? value : Math.min(value, right)
}

export default function Trends({ data, today, open, selectDay }: { data: Data; today: string; open: (id: string) => void; selectDay: (date: string) => void }) {
  const [metric, setMetric] = useState<Metric>('volume')
  const [range, setRange] = useState<4 | 8>(4)
  const [challengeId, setChallengeId] = useState('push-up')
  const challenge = data.challenges.find(({ id }) => id === challengeId) ?? data.challenges[0]
  const finished = data.sessions.filter(({ status }) => status === 'completed').sort((a, b) => b.startedAt - a.startedAt)
  const recentWalks = [...data.walks].sort((a, b) => b.at - a.at).slice(0, 8)
  const points = weeks(today, range).map(({ from, next, label }) => {
    const ids = new Set(finished.filter(({ localDate }) => localDate >= from && localDate < next).map(({ id }) => id))
    const volume = data.sets.filter((set) => ids.has(set.sessionId) && set.completedAt !== undefined).reduce((sum, set) => sum + (set.reps ?? 0) * (set.weightKg ?? 0), 0)
    const cardio = data.walks.filter(({ localDate }) => localDate >= from && localDate < next).reduce((sum, item) => sum + item.durationSeconds, 0) / 60
    const challengeSets = data.challengeLogs.flatMap((item) => item.challengeId === challenge?.id && item.localDate >= from && item.localDate < next && item.value !== null ? [achieved(item.value, item.right)] : [])
    const state = challengeSets.length ? Math.max(...challengeSets) : undefined
    const goals = data.challenges.filter((item) => data.challengeLogs.some((log) => log.challengeId === item.id && log.localDate < next &&
      log.unit === item.unit && log.value !== null && achieved(log.value, log.right) >= item.milestoneMin)).length
    return { label, volume, cardio: Math.round(cardio * 10) / 10, challenge: state, goals }
  })
  const unit = metric === 'challenge' && challenge ? units[challenge.unit] : metrics[metric].unit
  const hasData = finished.length > 0 || data.walks.length > 0 || data.challengeLogs.length > 0

  return <div className="page-enter">
    <div className="page-heading"><div><h1>训练趋势<span className="heading-period">.</span></h1><p>查看实际训练量、挑战能力和有氧记录。</p></div></div>
    <div className="trend-metrics" role="group" aria-label="趋势指标">
      {metricKeys.map((key) => {
        const { label, unit, icon: Icon } = metrics[key]
        const value = points.at(-1)?.[key]
        return <button key={key} className="panel trend-metric" type="button" aria-pressed={metric === key} onClick={() => setMetric(key)}>
          <span><Icon size={17} />{label}</span><strong>{value === undefined || !hasData ? '—' : value.toLocaleString('zh-CN')} <small>{key === 'challenge' && challenge ? units[challenge.unit] : unit}</small></strong>
        </button>
      })}
    </div>
    <section className="panel chart-panel" aria-label={metrics[metric].label}>
      <div className="panel-top"><div><h2>{metrics[metric].label}</h2><p>最近 {range} 周 · {metric === 'goals' ? '累计实际达到阶段下限的动作' : '本地训练记录'}</p></div>
        <div className="segmented" role="group" aria-label="趋势时间范围"><button aria-pressed={range === 4} onClick={() => setRange(4)}>4 周</button><button aria-pressed={range === 8} onClick={() => setRange(8)}>8 周</button></div>
      </div>
      {metric === 'challenge' && !!data.challenges.length && <label className="field chart-filter"><span>选择挑战动作</span><select value={challenge?.id ?? ''} onChange={(event) => setChallengeId(event.target.value)}>{data.challenges.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {hasData && points.some((point) => point[metric] !== undefined) ? <div className="chart-frame">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 700, height: 250 }}>
          <AreaChart data={points} margin={{ top: 12, right: 18, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} tickMargin={12} />
            <YAxis width={44} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} allowDecimals={metric === 'cardio'} />
            <Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--line)', borderRadius: 8 }} labelStyle={{ color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} formatter={(value) => [String(value) + ' ' + unit, metrics[metric].label]} />
            <Area type="monotone" dataKey={metric} stroke="var(--accent)" strokeWidth={2.5} fill="var(--accent-soft)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div> : <div className="empty-data"><Activity size={28} /><strong>暂无可绘制的记录</strong><p>保存训练后，这里会显示对应的周趋势。</p></div>}
    </section>
    <section className="panel history-panel"><div className="panel-top"><h2>正式训练历史</h2><span className="state-tag">{finished.length} 次</span></div>
      {!finished.length && <p className="empty-inline">暂无已保存训练。</p>}
      {finished.map((item) => <div className="history-row actual-history" key={item.id}><span className="task-icon"><Dumbbell size={18} /></span>
        <div><strong>{item.plan.name}</strong><small>{item.plan.english}</small></div><span>{item.localDate}</span>
        <strong>{Math.max(1, Math.round(item.elapsedSeconds / 60))} 分钟</strong>
        <Button variant="ghost" size="small" onClick={() => open(item.id)} aria-label={'查看 ' + item.plan.name + ' 历史记录'}>查看<ArrowRight size={15} /></Button></div>)}
    </section>
    {recentWalks.length > 0 && <section className="panel history-panel"><div className="panel-top"><h2>最近有氧</h2></div>
      {recentWalks.map((item) => <div className="history-row actual-history" key={item.id}><span className="task-icon"><Mountain size={18} /></span><strong>坡度走</strong>
        <span>{item.localDate}</span><strong>{Math.round(item.durationSeconds / 6) / 10} 分钟</strong><Button variant="ghost" size="small" onClick={() => selectDay(item.localDate)}>当天<ArrowRight size={15} /></Button></div>)}
    </section>}
  </div>
}
