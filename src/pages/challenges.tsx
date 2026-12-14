import { ArrowRight, ChevronDown, Clock3, HeartPulse, Settings2, Target } from 'lucide-react'
import { ChallengeIcon } from '@/components/challenge-icon'
import { QuickEntry, QuickFeedback, useQuickRegistration, type QuickChallenge } from '@/components/quick-registration'
import { Button } from '@/components/ui/button'
import type { Data } from '@/data/database'
import { stageLabel, units } from '@/data/format'
import type { Plan } from '@/data/schema'
import { challengeOverview } from '@/data/training-display'
import { useClock } from '@/lib/training-data'

interface ChallengesProps {
  date: string
  data: Data
  plan?: Plan
  open: (id: string) => void
  configure: (id: string) => void
  quickChallenge: QuickChallenge
}

export function Challenges({ date, data, plan, open, configure, quickChallenge }: ChallengesProps) {
  const now = useClock(false)
  const entry = useQuickRegistration(quickChallenge)
  const items = challengeOverview(data, date, now, plan?.loadAreas ?? [], plan?.type === 'rest')
  const count = items.reduce((sum, item) => sum + item.count, 0)
  const active = items.filter((item) => item.count > 0).length
  const rests = items.filter((item) => item.rested).length

  return (
    <div className="page-enter">
      <div className="page-heading"><div><h1>每日挑战<span className="heading-period">.</span></h1></div></div>
      <section className="panel challenge-summary"><span className="icon-well"><Target size={23} /></span><div><h2>今日已登记</h2><p>{active} 个动作{rests ? ' · ' + rests + ' 项主动休息' : ''}</p></div><strong>{count}<span> 组</span></strong></section>
      <QuickFeedback entry={entry} />
      <div className="plan-grid challenge-card-grid">
        {items.map(({ item, count, status, lastLabel, nextLabel, recoveryAdvice, reached, progress, best, initial, totalLabel }) => (
          <section className="panel plan-card challenge-card" key={item.id}>
            <div className="challenge-card-heading">
              <span className="task-icon" data-motion={item.id}><ChallengeIcon id={item.id} size={26} /></span>
              <div><h2>{item.name}</h2><p className="plan-english">{item.english}</p></div>
              <span className={'state-tag challenge-state state-' + status.tone}>{status.label}</span>
            </div>
            <div className="challenge-card-metrics">
              <div><span>今日完成</span><strong>{count}<small>{item.plannedSets ? '/ ' + item.plannedSets + ' ' : ''}组</small></strong></div>
              <div><span>单组目标</span><strong>{item.target}<small>{units[item.unit]}</small></strong></div>
              <div><span>阶段目标</span><strong className="stage-value">{stageLabel(item)}</strong></div>
            </div>
            <div className="challenge-stage-summary">
              <div><span>计划目标进度</span><strong>{progress}%</strong></div>
              <progress className="analysis-progress" value={progress} max={100} aria-label={item.name + '目标进度'} />
            </div>
            <details className="challenge-details">
              <summary><Clock3 size={15} /><span>间隔 {item.intervalHours} 小时</span><strong>{status.tone === 'wait' ? '下次 ' : ''}{nextLabel}</strong><ChevronDown size={16} /></summary>
              <dl className="challenge-facts">
                <div><dt>今日实测总量</dt><dd>{totalLabel}</dd></div>
                <div><dt>上次训练</dt><dd>{lastLabel}</dd></div>
                <div><dt>初始目标</dt><dd>{initial} {units[item.unit]}{item.milestoneMax !== item.milestoneMin ? ' · 达到下限计为 100%' : ''}</dd></div>
                <div><dt>进阶幅度</dt><dd>+{item.step} {units[item.unit]}</dd></div>
                <div><dt>历史最佳实测</dt><dd>{best === undefined ? '暂无记录' : best + ' ' + units[item.unit]}</dd></div>
              </dl>
            </details>
            {reached && <p><span className="state-tag state-ready">阶段目标达成</span></p>}
            {recoveryAdvice && <p className="challenge-load"><HeartPulse size={16} />{recoveryAdvice}</p>}
            <div className="challenge-card-actions">
              <QuickEntry item={item} entry={entry} />
              <Button variant="outline" className="plan-action" onClick={() => open(item.id)}>登记挑战<ArrowRight size={16} /></Button>
              <Button variant="outline" size="icon" onClick={() => configure(item.id)} aria-label={'配置 ' + item.name}><Settings2 size={17} /></Button>
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
