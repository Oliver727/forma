import { useState } from 'react'
import { Check, Target } from 'lucide-react'
import { ChallengeIcon } from '@/components/challenge-icon'
import { challengeAnalysis, type DateRange } from '@/data/analysis'
import type { Data } from '@/data/database'
import { defaultChallenges } from '@/data/defaults'
import { stageLabel, timeLabel, units } from '@/data/format'
import { AnalysisChart, Metrics, measure } from './analysis-chart'

const reasons = { increase: '确认进阶', reduce: '主动减量', manual: '调整目标', maintain: '维持目标' }

export function ChallengeTrends({ data, range, today }: { data: Data; range: DateRange; today: string }) {
  const [challengeId, setChallengeId] = useState('')
  const order = new Map(defaultChallenges.map(({ id }, index) => [id, index]))
  const choices = [...data.challenges].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99))
  const current = choices.find(({ id }) => id === challengeId) ?? choices[0]

  if (!current) return <section className="panel chart-panel"><h2>每日挑战</h2><p className="empty-inline">暂无挑战配置。</p></section>

  const model = challengeAnalysis(current, data.challengeLogs.filter(({ localDate }) => localDate <= today),
    data.progressions.filter(({ localDate }) => localDate <= today), range)
  const unit = units[current.unit]
  const unilateral = current.unit === 'sides'
  const totalTracks = unilateral ? [{ key: 'total', label: '左侧累计' }, { key: 'right', label: '右侧累计' }]
    : [{ key: 'total', label: '实际完成总量' }]

  return <div className="analysis-flow">
    <div className="analysis-section-heading"><div><h2>每日挑战</h2><p>每个动作独立比较目标、完成量和主观疲劳。</p></div></div>
    <div className="challenge-choices" role="group" aria-label="选择挑战动作">
      {choices.map((item) => <button className="panel challenge-choice" type="button" key={item.id} aria-pressed={current.id === item.id} onClick={() => setChallengeId(item.id)}>
        <span className="task-icon"><ChallengeIcon id={item.id} /></span><span><strong>{item.name}</strong><small>{item.english}</small></span>
      </button>)}
    </div>
    <div className="panel analysis-stage" aria-label={current.name + '阶段进度'}>
      <span className={'icon-well ' + (model.achieved ? 'recovery-icon' : '')}>{model.achieved ? <Check size={22} /> : <Target size={22} />}</span>
      <div className="stage-description"><h3>{model.achieved ? '已达到阶段目标' : '当前阶段进度'}</h3>
        <p>{model.achieved ? '实测成绩已达到阶段下限。下一阶段由你设置。' : model.best === undefined
          ? '登记单组实际成绩后计算。' : '按历史最佳实际完成量与当前阶段下限计算。'}</p></div>
      <div className="stage-progress"><progress className="analysis-progress" max={100} value={model.percent} aria-label="阶段进度百分比" />
        <strong>{model.percent}<small>%</small></strong></div>
    </div>
    <Metrics label={current.name + '目标与实际成绩'} items={[
      { title: '初始单组目标', value: measure(model.initial, unit, 0) },
      { title: '当前单组目标', value: measure(current.target, unit, 0) },
      { title: '历史最佳实际完成量', value: measure(model.best, unit, 0), note: unilateral ? '取同一组中两侧较低值' : '单组实际最佳' },
      { title: '当前阶段目标', value: stageLabel(current), note: model.achieved ? '已达成' : undefined },
    ]} />
    <AnalysisChart title={current.name + '目标与实测'} description={unilateral ? '目标按当天最后设定显示，实测取单组两侧较低值，再取当日最佳。' : '显示当天最后设定的目标和当日最佳实际完成量。'}
      range={range} points={model.ability} series={[{ key: 'best', label: '当日最佳实测' }, { key: 'target', label: '单组目标', step: true, dashed: true }]}
      unit={unit} decimals={0} />
    <div className="analysis-grid">
      <AnalysisChart title="每日实际完成组数" description={'所选范围已登记 ' + model.logs + ' 组。'} range={range} points={model.daily}
        series={[{ key: 'sets', label: '完成组数' }]} unit="组" decimals={0} />
      <AnalysisChart title="每日实际完成总量" description={unilateral ? '左右侧按实际次数分别累计。' : '累计当天已登记完成量。'}
        range={range} points={model.daily} series={totalTracks} unit={unilateral ? '次' : unit} decimals={0} />
      <AnalysisChart title="疲劳程度变化" description="按天显示各疲劳等级的组数，仅统计已填写评价的训练组。"
        range={range} points={model.daily} series={[{ key: 'easy', label: '轻松' }, { key: 'moderate', label: '适中' }, { key: 'hard', label: '困难' }]} unit="组" decimals={0} />
      <section className="panel history-panel">
        <div className="panel-top"><div><h2>进阶与目标变更历史</h2><p>按所选时间范围显示用户确认的记录。</p></div></div>
        {model.history.length ? <div className="analysis-table-scroll" tabIndex={0} role="region" aria-label="进阶与目标变更">
          <table className="analysis-table"><thead><tr><th scope="col">日期</th><th scope="col">决定</th><th scope="col">目标</th></tr></thead>
            <tbody>{model.history.map((entry) => <tr key={entry.id}><th scope="row">{entry.localDate} · {timeLabel(entry.at)}</th><td>{reasons[entry.reason]}</td>
              <td>{entry.from === entry.to ? measure(entry.to, unit, 0) : entry.from + ' → ' + measure(entry.to, unit, 0)}</td></tr>)}</tbody>
          </table>
        </div> : <p className="empty-inline">此范围暂无进阶或目标变更。</p>}
      </section>
    </div>
  </div>
}
