import { ArrowRight, Clock3, HeartPulse, Settings2, Target } from 'lucide-react'
import { ChallengeIcon } from '@/components/challenge-icon'
import { Button } from '@/components/ui/button'
import type { Data } from '@/data/database'
import { defaultChallenges } from '@/data/defaults'
import { challengeValue, elapsedLabel, stageLabel, timeLabel, units } from '@/data/format'
import type { Challenge, Plan } from '@/data/schema'
import { useClock } from '@/lib/training-data'

export function orderedChallenges(items: Challenge[]) {
  return [...items].sort((a, b) => defaultChallenges.findIndex((item) => item.id === a.id) - defaultChallenges.findIndex((item) => item.id === b.id))
}

export function Challenges({ date, data, plan, open, configure }: { date: string; data: Data; plan?: Plan; open: (id: string) => void; configure: (id: string) => void }) {
  const now = useClock(false)
  const day = data.days.find((item) => item.date === date)
  const logsToday = data.challengeLogs.filter(({ localDate }) => localDate === date)

  return (
    <div className="page-enter">
      <div className="page-heading"><div><h1>每日挑战<span className="heading-period">.</span></h1><p>按实际完成的组登记。可维持目标、主动减量或休息。</p></div></div>
      <section className="panel challenge-summary"><span className="icon-well"><Target size={23} /></span><div><h2>今日已登记</h2><p>{new Set(logsToday.map((log) => log.challengeId)).size} 个动作{day?.challengeRest?.length ? ' · ' + day.challengeRest.length + ' 项主动休息' : ''}</p></div><strong>{logsToday.length}<span> 组</span></strong></section>
      <div className="plan-grid">
        {orderedChallenges(data.challenges).map((challenge) => {
          const entries = data.challengeLogs.filter((log) => log.challengeId === challenge.id).sort((a, b) => b.at - a.at)
          const latest = entries[0]
          const next = latest ? latest.at + challenge.intervalHours * 3600000 : undefined
          const count = logsToday.filter((log) => log.challengeId === challenge.id).length
          const rested = day?.challengeRest?.includes(challenge.id)
          return (
            <section className="panel plan-card challenge-card" key={challenge.id}>
              <div className="panel-top"><span className="task-icon"><ChallengeIcon id={challenge.id} size={22} /></span>
                <span className={'state-tag ' + (rested ? 'state-rest' : count > 0 ? 'state-done' : '')}>{rested ? '主动休息' : count ? '已登记 ' + count + ' 组' : '未登记'}</span></div>
              <div><h2>{challenge.name}</h2><p className="plan-english">{challenge.english}</p></div>
              <div className="challenge-card-metrics"><div><span>当前单组</span><strong>{challenge.target}<small>{units[challenge.unit]}</small></strong></div>
                <div><span>阶段目标</span><strong className="stage-value">{stageLabel(challenge)}</strong></div></div>
              <div className="plan-meta"><span><Clock3 size={15} />间隔 {challenge.intervalHours} 小时</span><span>进阶 +{challenge.step} {units[challenge.unit]}</span></div>
              <p className="field-hint">{latest ? '上次 ' + elapsedLabel(now - latest.at) + ' · ' + challengeValue(latest) : '暂无上次训练'}<br />
                {next === undefined ? '当前可按恢复情况安排' : '下次建议 ' + timeLabel(next, true) + (next <= now ? ' · 间隔已到' : '')}</p>
              {plan?.loadAreas.includes(challenge.load) && <p className="challenge-load"><HeartPulse size={16} />与当日计划负荷重叠，建议减量</p>}
              <div className="plan-buttons"><Button variant="outline" className="plan-action" onClick={() => open(challenge.id)}>登记挑战<ArrowRight size={16} /></Button>
                <Button variant="outline" size="icon" onClick={() => configure(challenge.id)} aria-label={'配置 ' + challenge.name}><Settings2 size={17} /></Button></div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
