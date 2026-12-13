import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cardioAnalysis, type DateRange } from '@/data/analysis'
import { timeLabel } from '@/data/format'
import type { Walk } from '@/data/schema'
import { AnalysisChart, Metrics, measure } from './analysis-chart'

export function CardioTrends({ walks, range, selectDay }: { walks: Walk[]; range: DateRange; selectDay: (day: string) => void }) {
  const [period, setPeriod] = useState<'daily' | 'weekly'>('daily')
  const model = cardioAnalysis(walks, range)
  const averageDescription = '按实际运动时长加权。'
  return <div className="analysis-flow">
    <div className="analysis-section-heading"><div><h2>有氧运动</h2><p>根据每次坡度走的实际登记计算。</p></div></div>
    <Metrics label="有氧训练区间汇总" items={[
      { title: '有氧总时长', value: model.logs.length ? measure(model.minutes, '分钟') : '—', note: model.logs.length + ' 次已登记' },
      { title: '实际平均速度', value: measure(model.speed, 'km/h') },
      { title: '实际平均坡度', value: measure(model.incline, '%') },
      { title: '平均心率', value: measure(model.heartRate, 'bpm', 0), note: '仅计算有心率的记录' },
    ]} />
    <AnalysisChart title={period === 'daily' ? '每日有氧时长' : '每周有氧时长'}
      description={period === 'daily' ? '合计当天实际运动分钟数。' : '按当地周一分组，边界周仅计入所选日期。'}
      range={range} points={model[period]} series={[{ key: 'minutes', label: '实际时长', bar: true }]} unit="分钟" tableDate={period === 'daily' ? '日期' : '周起始'}
      control={<div className="segmented analysis-segmented" role="group" aria-label="有氧时长汇总方式">
        <button type="button" aria-pressed={period === 'daily'} onClick={() => setPeriod('daily')}>每日</button>
        <button type="button" aria-pressed={period === 'weekly'} onClick={() => setPeriod('weekly')}>每周</button>
      </div>} />
    <div className="analysis-grid">
      <AnalysisChart title="实际速度趋势" description={averageDescription} range={range} points={model.daily}
        series={[{ key: 'speed', label: '实际平均速度' }]} unit="km/h" decimals={2} />
      <AnalysisChart title="实际坡度趋势" description={averageDescription} range={range} points={model.daily}
        series={[{ key: 'incline', label: '实际平均坡度' }]} unit="%" decimals={2} />
      <AnalysisChart title="平均心率趋势" description="按已填写心率的训练时长加权，未填写的记录留空。" range={range} points={model.daily}
        series={[{ key: 'heartRate', label: '平均心率' }]} unit="bpm" decimals={0} />
      <section className="panel history-panel">
        <div className="panel-top"><h2>有氧训练历史</h2><span className="state-tag">{model.logs.length} 次</span></div>
        {model.logs.length ? <div className="analysis-table-scroll" tabIndex={0} role="region" aria-label="坡度走实测数据">
          <table className="analysis-table"><thead><tr><th scope="col">日期</th><th scope="col">时长</th><th scope="col">速度</th>
            <th scope="col">坡度</th><th scope="col">平均心率</th><th scope="col">记录</th></tr></thead>
            <tbody>{model.logs.map((item) => <tr key={item.id}><th scope="row">{item.localDate} · {timeLabel(item.at)}</th>
              <td>{measure(item.durationSeconds / 60, '分钟', 2)}</td><td>{measure(item.speedKph, 'km/h', 2)}</td><td>{measure(item.inclinePercent, '%', 2)}</td>
              <td>{measure(item.heartRate, 'bpm', 0)}</td><td><Button variant="ghost" size="small" onClick={() => selectDay(item.localDate)}>当天<ArrowRight size={15} /></Button></td></tr>)}</tbody>
          </table>
        </div> : <p className="empty-inline">此范围暂无坡度走记录。</p>}
      </section>
    </div>
  </div>
}
