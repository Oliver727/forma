import { useMemo, useState } from 'react'
import { ArrowRight, Dumbbell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  inRange, kindLabels, movementAnalysis, strengthEntries, strengthOverview, type DateRange, type StrengthKind,
} from '@/data/analysis'
import type { Data } from '@/data/database'
import { sides, timeLabel } from '@/data/format'
import { AnalysisChart, EmptyChart, Metrics, measure } from './analysis-chart'
import { MovementCombobox } from './movement-combobox'

interface Props {
  data: Data
  range: DateRange
  today: string
  open: (id: string) => void
}

const trackingModes: StrengthKind[] = ['bodyweight', 'weighted', 'timed', 'unclassified']
const countedSets = [{ key: 'sets', label: '有效组数', bar: true }]
const performance = {
  bestReps: { title: '单组最佳次数', unit: '次', series: 'reps' },
  heaviest: { title: '最大外加负重', unit: 'kg', series: 'weight' },
  longest: { title: '单组最长时间', unit: '秒', series: 'seconds' },
  volume: { title: '外加负重容量', unit: 'kg·次', series: 'volume' },
  rir: { title: '平均 RIR', unit: '', series: 'rir' },
  sets: { title: '有效训练组', unit: '组', series: 'sets' },
} as const

type PerformanceKey = keyof typeof performance
type SessionStats = ReturnType<typeof movementAnalysis>['history'][number]

function displayDate(when: string, startedAt: number) {
  return when + ' · ' + timeLabel(startedAt)
}

function delta(current: number | undefined, previous: number | undefined, unit: string) {
  if (current === undefined || previous === undefined) return '—'
  const diff = Math.round((current - previous) * 10) / 10
  return (diff > 0 ? '+' : '') + measure(diff, unit)
}

function varyingLoad(key: PerformanceKey, kind: StrengthKind) {
  if (key === 'bestReps' && kind === 'weighted') return 'bestRepsWeight'
  if (key === 'longest') return 'longestWeight'
}

function formatPerformance(row: SessionStats | undefined, key: PerformanceKey, kind: StrengthKind) {
  const value = row?.[key]
  const loadKey = varyingLoad(key, kind)
  const result = measure(value, performance[key].unit)
  if (!loadKey || value === undefined) return result
  const weight = row?.[loadKey]
  return result + ' · ' + (weight === undefined ? '负重未填' : weight === 0 ? '自重' : measure(weight, 'kg'))
}

function comparePerformance(current: SessionStats | undefined, previous: SessionStats | undefined, key: PerformanceKey, kind: StrengthKind) {
  const loadKey = varyingLoad(key, kind)
  if (loadKey && (current?.[loadKey] === undefined || current?.[loadKey] !== previous?.[loadKey])) return '—'
  return delta(current?.[key], previous?.[key], performance[key].unit)
}

function SetDistribution({ muscles, total }: { muscles: { name: string; count: number }[]; total: number }) {
  return <section className="panel chart-panel analysis-chart" aria-label="主肌群训练组分布">
    <div className="panel-top"><div><h2>主肌群训练组分布</h2><p>每组按一个主肌群计算，自定义动作可显示为未归类。</p></div></div>
    {muscles.length ? <ul className="muscle-bars">
      {muscles.map(({ name, count }) => <li key={name}>
        <span>{name}</span><div className="muscle-track" aria-hidden><i style={{ width: 100 * count / total + '%' }} /></div><strong>{count} 组</strong>
      </li>)}
    </ul> : <EmptyChart />}
  </section>
}

function ActivityHistory({ data, range, open }: Pick<Props, 'data' | 'range' | 'open'>) {
  const sessions = data.sessions.filter(({ status, localDate }) => status === 'completed' && inRange(localDate, range))
    .sort((a, b) => b.localDate.localeCompare(a.localDate) || b.startedAt - a.startedAt)
  return <section className="panel history-panel">
    <div className="panel-top"><h2>正式训练历史</h2><span className="state-tag">{sessions.length} 次</span></div>
    {!sessions.length && <p className="empty-inline">此范围暂无已保存会话。</p>}
    {sessions.map((item) => <div className="history-row actual-history" key={item.id}><span className="task-icon"><Dumbbell size={18} /></span>
      <div><strong>{item.plan.name}</strong><small>{item.plan.english}</small></div><span>{item.localDate}</span>
      <strong>{item.elapsedSeconds < 60 ? measure(item.elapsedSeconds, '秒', 0) : measure(item.elapsedSeconds / 60, '分钟')}</strong>
      <Button variant="ghost" size="small" onClick={() => open(item.id)} aria-label={'查看 ' + item.plan.name + ' 历史记录'}>查看<ArrowRight size={15} /></Button></div>)}
  </section>
}

export function StrengthTrends({ data, range, today, open }: Props) {
  const [movementId, setMovementId] = useState('')
  const [selectedKind, setKind] = useState<StrengthKind>()
  const entries = useMemo(() => strengthEntries(data).filter(({ date }) => date <= today), [data, today])
  const library = new Map(data.movements.map((movement) => [movement.id, movement]))
  for (const { movement } of entries) if (!library.has(movement.id)) library.set(movement.id, movement)
  const activeMovementIds = new Set(entries.map(({ movement }) => movement.id))
  const options = Array.from(library.values()).sort((a, b) =>
    Number(activeMovementIds.has(b.id)) - Number(activeMovementIds.has(a.id)) || a.name.localeCompare(b.name, 'zh-CN'))
  const current = library.get(movementId)
  const movementEntries = current ? entries.filter(({ movement }) => movement.id === current.id) : []
  const availableKinds = trackingModes.filter((kind) => movementEntries.some((entry) => entry.kind === kind))
  const kind = selectedKind && availableKinds.includes(selectedKind) ? selectedKind : availableKinds[0]
  const comparable = movementEntries.filter((entry) => entry.kind === kind)
  const overall = strengthOverview(entries.filter(({ date }) => inRange(date, range)))
  const model = current ? movementAnalysis(comparable, range) : undefined
  const primaryStatistic: PerformanceKey[] = kind === 'weighted' ? ['bestReps', 'heaviest', 'volume'] :
    kind === 'timed' ? ['longest'] : kind === 'bodyweight' ? ['bestReps'] : []
  const compareKeys: PerformanceKey[] = [...primaryStatistic, 'sets', ...(kind === 'weighted' || kind === 'bodyweight' ? ['rir'] as const : [])]

  return <div className="analysis-flow">
    <div className="analysis-section-heading"><div><h2>正式力量训练</h2><p>有效组来自已保存的力量会话。左右侧分别计组。</p></div>
      <MovementCombobox options={options} selected={movementId} onSelect={(id) => { setMovementId(id); setKind(undefined) }} />
    </div>
    {!current && !overall.sets && <section className="panel chart-panel"><EmptyChart>
      {entries.length ? '换一个时间范围查看已有的力量训练。' : '保存第一次力量训练后，这里会显示每周组数和肌群分布。'}
    </EmptyChart></section>}
    {!current && overall.sets > 0 && <>
      <Metrics label="力量训练概览" items={[
        { title: '有效训练组', value: measure(overall.sets, '组') },
        { title: '力量训练会话', value: measure(overall.sessions, '次') },
        { title: '外加负重容量', value: measure(overall.volume, 'kg·次'), note: '外加重量 × 实际次数' },
      ]} />
      <div className="analysis-grid">
        <AnalysisChart title="每周有效训练组数" description="按当地周一分组，边界周仅计入所选日期。" range={range} points={overall.weekly} series={countedSets} unit="组" decimals={0} tableDate="周起始" />
        <SetDistribution muscles={overall.muscles} total={overall.sets} />
      </div>
    </>}
    {!current && data.sessions.some(({ status, localDate }) => status === 'completed' && inRange(localDate, range)) &&
      <ActivityHistory data={data} range={range} open={open} />}
    {current && model && <>
      <div className="panel analysis-context">
        <div><h3>{current.name}</h3><p>{current.english}</p></div>
        {availableKinds.length > 0 && <div className="segmented analysis-segmented" role="group" aria-label="动作成绩类型">
          {availableKinds.map((id) => <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{kindLabels[id]}</button>)}
        </div>}
      </div>
      {!kind ? <section className="panel chart-panel"><EmptyChart>保存此动作的力量训练后，即可查看历史表现。</EmptyChart></section> : <>
        <Metrics label="所选动作区间汇总" items={[
          { title: '所选范围有效组', value: measure(model.overview.sets, '组') },
          { title: '所选范围会话', value: measure(model.overview.sessions, '次') },
          ...(kind === 'weighted' ? [{ title: '所选范围容量', value: measure(model.overview.volume, 'kg·次') }] : []),
          ...(kind === 'bodyweight' || kind === 'weighted' ? [{ title: '所选范围平均 RIR', value: measure(model.overview.rir), note: '仅计算已填写的次数组' }] : []),
        ]} />
        {kind !== 'unclassified' && <section className="panel history-panel analysis-pr">
          <div className="panel-top"><div><h2>个人历史最佳</h2><p>同一动作、同一成绩类型的全部记录。</p></div></div>
          <Metrics label="个人历史最佳成绩" items={[
            ...(model.best.reps ? [{ title: '单组最佳完成次数', value: measure(model.best.reps.value, '次'),
              note: model.best.reps.entry.date + ' · ' + (kind === 'weighted' ? measure(model.best.reps.entry.set.weightKg, 'kg') + ' · ' : '') + sides[model.best.reps.entry.set.side] }] : []),
            ...(model.best.weight ? [{ title: '最大外加负重', value: measure(model.best.weight.value, 'kg'),
              note: model.best.weight.entry.date + ' · ' + measure(model.best.weight.entry.set.reps, '次') + ' · ' + sides[model.best.weight.entry.set.side] }] : []),
            ...(model.best.seconds ? [{ title: '单组最长时间', value: measure(model.best.seconds.value, '秒'),
              note: model.best.seconds.entry.date + ' · ' + sides[model.best.seconds.entry.set.side] + (model.best.seconds.entry.set.weightKg ? ' · ' + measure(model.best.seconds.entry.set.weightKg, 'kg') : '') }] : []),
          ]} />
        </section>}
        <div className="analysis-grid">
          {primaryStatistic.map((key) => <AnalysisChart key={key} title={performance[key].title}
            description={key === 'volume' ? '每日外加重量 × 实际次数的合计。' : '每日实测最佳，具体负重见会话对比。'}
            range={range} points={model.daily} series={[{ key: performance[key].series, label: performance[key].title }]} unit={performance[key].unit}
            decimals={key === 'longest' || key === 'bestReps' ? 0 : 1} />)}
          <AnalysisChart title="每周有效训练组数" description={kind === 'unclassified' ? '缺少实际负重的训练组可查看原始会话。' : '按当地周一分组。'}
            range={range} points={model.overview.weekly} series={countedSets} unit="组" decimals={0} tableDate="周起始" />
          {(kind === 'bodyweight' || kind === 'weighted') && <AnalysisChart title="RIR 变化趋势" description="当天有填写 RIR 的次数组平均值，0 也是有效记录。"
            range={range} points={model.daily} series={[{ key: 'rir', label: '平均 RIR' }]} />}
        </div>
        <section className="panel history-panel">
          <div className="panel-top"><div><h2>最近两次对比</h2><p>所选范围内同一动作及成绩类型。次数和时长仅在条件相同的组之间计算差值。</p></div></div>
          {model.history[0] ? <div className="analysis-table-scroll" tabIndex={0} role="region" aria-label="最近两次训练数据比较">
            <table className="analysis-table"><thead><tr><th scope="col">指标</th><th scope="col">最近一次</th><th scope="col">上一次</th><th scope="col">变化</th></tr></thead>
              <tbody><tr><th scope="row">时间</th>{[model.history[0], model.history[1]].map((item, index) =>
                <td key={index}>{item ? displayDate(item.session.localDate, item.session.startedAt) : '暂无'}</td>)}<td>—</td></tr>
                {compareKeys.map((key) => <tr key={key}><th scope="row">{performance[key].title}</th>
                  <td>{formatPerformance(model.history[0], key, kind)}</td><td>{formatPerformance(model.history[1], key, kind)}</td>
                  <td>{comparePerformance(model.history[0], model.history[1], key, kind)}</td></tr>)}
              </tbody></table>
          </div> : <p className="empty-inline">所选范围暂无此类会话。</p>}
        </section>
        <section className="panel history-panel">
          <div className="panel-top"><h2>动作历史表现</h2><span className="state-tag">{model.history.length} 次</span></div>
          {model.history.length ? <div className="analysis-table-scroll" tabIndex={0} role="region" aria-label="动作历史数据">
            <table className="analysis-table"><thead><tr><th scope="col">训练日期</th>
              {compareKeys.map((key) => <th key={key} scope="col">{performance[key].title}</th>)}<th scope="col">会话</th></tr></thead>
              <tbody>{model.history.map((row) => <tr key={row.session.id}><th scope="row">{displayDate(row.session.localDate, row.session.startedAt)}</th>
                {compareKeys.map((key) => <td key={key}>{formatPerformance(row, key, kind)}</td>)}
                <td><Button variant="ghost" size="small" onClick={() => open(row.session.id)} aria-label={'查看 ' + row.session.plan.name + ' 历史记录'}>查看<ArrowRight size={15} /></Button></td></tr>)}
              </tbody></table>
          </div> : <p className="empty-inline">调整时间范围可查看其他日期的成绩。</p>}
        </section>
      </>}
    </>}
  </div>
}
