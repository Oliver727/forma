import { ArrowDownRight, ArrowRight, CalendarDays, Check, ChevronDown, ChevronRight, CircleCheck, Dumbbell, HeartPulse, Layers3, Mountain, Play, SlidersHorizontal, Target } from 'lucide-react'
import { useMemo } from 'react'
import { ChallengeIcon } from '@/components/challenge-icon'
import { DayHistory } from '@/components/history-calendar'
import { QuickEntry, QuickFeedback, useQuickRegistration, type QuickChallenge } from '@/components/quick-registration'
import { Button } from '@/components/ui/button'
import type { Data } from '@/data/database'
import { dateKey, fromDateKey, units } from '@/data/format'
import { historyMarks } from '@/data/history'
import type { Plan, PlanSnapshot, Session, WalkTarget } from '@/data/schema'
import { resolvePlan, resolveWalk } from '@/data/selectors'
import { challengeOverview, plannedGroupCount } from '@/data/training-display'
import { useClock } from '@/lib/training-data'

const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const dateLabel = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })

function WeekStrip({ date, today, data, select }: { date: Date; today: string; data: Data; select: (date: string) => void }) {
  const offset = (date.getDay() + 6) % 7
  const marks = useMemo(() => historyMarks(data), [data])
  return (
    <div className="week-strip" aria-label="本周日期">
      {weekdays.map((day, index) => {
        const dayDate = new Date(date.getFullYear(), date.getMonth(), date.getDate() + index - offset)
        const key = dateKey(dayDate)
        const mark = marks.get(key)
        const logged = mark?.strength || mark?.challenge || mark?.cardio
        const rest = data.days.find((day) => day.date === key)?.strengthPlan?.type === 'rest' ||
          (key >= today && resolvePlan(data, key)?.type === 'rest')
        return <button type="button" key={day} className="week-day" aria-current={key === today ? 'date' : undefined}
          aria-pressed={offset === index} aria-label={dateLabel.format(dayDate) + (logged ? '，有训练记录' : '') + (rest ? '，恢复日' : '')}
          onClick={() => select(key)}>
          <span>{key === today ? '今' : day}</span><strong>{dayDate.getDate()}</strong>
          <span className="week-marks" aria-hidden="true">{logged && <i className="week-log" />}{rest && <HeartPulse size={11} />}</span>
        </button>
      })}
    </div>
  )
}

type Count = { done: number; total: number; label?: string }
function Progress({ strength, challenges, walk, title }: { strength: Count; challenges: Count; walk: Count; title: string }) {
  const done = strength.done + challenges.done + walk.done
  const total = strength.total + challenges.total + walk.total
  const percent = total ? Math.round(done / total * 100) : 0
  const metrics = [{ name: '正式训练', icon: Dumbbell, section: 'hero-title', ...strength },
    { name: '每日挑战', icon: Target, section: 'daily-title', ...challenges },
    { name: '坡度走', icon: Mountain, section: 'walk-title', ...walk }]
  return (
    <section className="panel progress-panel" aria-labelledby="progress-title">
      <div className="panel-top"><h2 id="progress-title">{title}</h2><span>{total ? <>已完成 <strong>{done} / {total}</strong> 项计划</> : '当天没有必做任务'}</span></div>
      <div className="progress-body">
        <div className="progress-ring" role="img" aria-label={total ? '已完成 ' + percent + '%' : '无待完成任务'}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="45" stroke="var(--track)" />
            <circle className="progress-arc" cx="50" cy="50" r="45" pathLength="100" strokeDasharray="100"
              strokeDashoffset={100 - percent} stroke={percent === 100 ? 'var(--success)' : 'var(--accent)'} />
          </svg>
          <div className="progress-ring-label"><strong>{total ? <>{percent}<span>%</span></> : '—'}</strong><small>完成率</small></div>
        </div>
        <div className="progress-legend">{metrics.map(({ name, icon: Icon, section, done, total, label }) =>
          <button key={name} type="button" onClick={() => document.getElementById(section)?.closest('section')?.scrollIntoView({
            block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          })}>
            <Icon size={17} /><span>{name}</span><strong>{label ?? (total ? <>{done}<small> / {total}</small></> : '自由安排')}</strong>
            {total > 0 && done === total ? <CircleCheck className="metric-complete" size={16} /> : <ChevronRight size={16} />}
          </button>)}</div>
      </div>
    </section>
  )
}

interface TodayProps {
  date: string
  today: string
  data: Data
  select: (key: string) => void
  openPlan: (plan: Plan) => void
  openSession: (id: string) => void
  openChallenge: (id: string) => void
  openWalk: (target?: WalkTarget) => void
  editDay: () => void
  openCalendar: () => void
  openSnapshot: (plan: PlanSnapshot) => void
  quickChallenge: QuickChallenge
}

export function Today({ date, today, data, select, openPlan, openSession, openChallenge, openWalk, editDay, openCalendar, openSnapshot, quickChallenge }: TodayProps) {
  const quick = useQuickRegistration(quickChallenge)
  const now = useClock(false)
  const selected = fromDateKey(date)
  const day = data.days.find((item) => item.date === date)
  const live = date === today
  const historical = date < today
  const dateSessions = data.sessions.filter((session) => session.localDate === date).sort((a, b) => b.startedAt - a.startedAt)
  const draft = dateSessions.find(({ status }) => status !== 'completed')
  const completed = dateSessions.filter(({ status }) => status === 'completed')
  const mainSession = draft ?? completed[0]
  const activeElsewhere = live && !draft ? data.sessions.find((item) => item.status !== 'completed') : undefined
  const current = !historical ? resolvePlan(data, date) : undefined
  const plan: PlanSnapshot | Plan | undefined = mainSession?.plan ?? current ?? day?.strengthPlan
  const strengthOptional = !plan || plan.type === 'rest' || day?.strengthRest
  const dateLogs = data.challengeLogs.filter(({ localDate }) => localDate === date)
  const dateWalks = data.walks.filter(({ localDate }) => localDate === date)
  const lastWalk = dateWalks.reduce<typeof dateWalks[number] | undefined>((last, walk) => !last || walk.at > last.at ? walk : last, undefined)
  const walkTarget = dateWalks[0]?.target ?? day?.walkTarget ?? (historical ? undefined : resolveWalk(data, plan))
  const recovery = !plan || plan.type === 'rest'
  const walkOptional = day?.walkRest || recovery || !walkTarget
  const challengeRows = challengeOverview(data, date, now, plan?.loadAreas ?? [], recovery)
  const plannedChallenges = live ? challengeRows.filter(({ item, rested }) => item.plannedSets > 0 && !rested) : []
  const strengthStatus = draft ? draft.status === 'paused' ? '已暂停' : '进行中' : completed.length ? '已完成' : day?.strengthRest || recovery ? '无必做训练' : '待开始'
  const strength: Count = { done: Number(!strengthOptional && completed.length > 0), total: Number(!strengthOptional),
    label: draft && completed.length ? '已完成 · 另有会话' : strengthStatus }
  const challenges: Count = {
    done: plannedChallenges.filter(({ item, count }) => count >= item.plannedSets).length,
    total: plannedChallenges.length,
    label: plannedChallenges.length ? undefined : dateLogs.length + ' 组 · 自由安排',
  }
  const walk: Count = { done: Number(!walkOptional && dateWalks.length > 0), total: Number(!walkOptional),
    label: dateWalks.length ? '已登记' : day?.walkRest ? '休息' : walkOptional ? '可选' : '待登记' }
  const advice = challengeRows.filter(({ item, rested }) => rested || plan?.loadAreas.includes(item.load) || (live && recovery))
  const draftSets = draft ? data.sets.filter(({ sessionId }) => sessionId === draft.id) : []
  const recordedDraftSets = draftSets.filter(({ completedAt }) => completedAt !== undefined).length

  function showSession(session: Session) { openSession(session.id) }

  return (
    <div className="page-enter today-page">
      <div className="page-heading today-heading">
        <div className="today-title"><h1>{live ? '今日训练' : historical ? '训练日记' : '训练日程'}<span className="heading-period">.</span></h1>
          <div className="date-actions">
            {!live && <button type="button" onClick={() => select(today)}>今天</button>}
            <label className="date-input">
              <span>{date.slice(0, 4) !== today.slice(0, 4) && selected.getFullYear() + '年'}{selected.getMonth() + 1}月{selected.getDate()}日<ChevronDown size={15} /></span>
              <input aria-label="选择日期" type="date" value={date} onChange={(event) => { if (event.target.value) select(event.target.value) }} />
            </label>
            <button type="button" className="calendar-trigger" onClick={openCalendar} aria-label="历史日历"><CalendarDays size={21} /></button>
          </div>
        </div>
        <div className="day-tools">
          <WeekStrip date={selected} today={today} data={data} select={select} />
        </div>
      </div>
      {activeElsewhere && <div className="panel resume-banner"><span className="icon-well"><Play size={18} /></span><div><strong>{activeElsewhere.plan.name} · 未完成会话</strong><p>{activeElsewhere.localDate}</p></div>
        <Button onClick={() => openSession(activeElsewhere.id)}>继续训练<ArrowRight size={16} /></Button></div>}
      <div className="today-grid">
        <section className="hero" aria-labelledby="hero-title">
          <img className="hero-photo" src={import.meta.env.BASE_URL + 'strength-hero.webp'} alt="" width="1120" height="747" fetchPriority="high" />
          <div className="hero-inner">
            <div className="hero-kicker"><Dumbbell size={17} />{historical ? '训练记录' : plan?.type === 'strength' ? '力量训练' : recovery ? '恢复日' : '活动度训练'}<span className="hero-status">{strengthStatus}</span></div>
            {!historical && <button className="hero-adjust" aria-label="调整当日安排" title="调整当日安排" onClick={editDay}><SlidersHorizontal size={18} /></button>}
            <div className="hero-title"><h2 id="hero-title">{plan?.name ?? (historical ? '暂无训练记录' : '自由安排')}</h2>{plan && <span>{plan.english}</span>}</div>
            {draft ? <div className="hero-draft">
              <div><span>已实际登记 {recordedDraftSets} 组</span><span>共 {draftSets.length} 组</span></div>
              <progress value={recordedDraftSets} max={draftSets.length || 1} aria-label="当前会话组数进度" />
            </div> : <>
              {(day?.strengthRest || recovery) && <p>{day?.strengthRest ? '已跳过当日正式训练' : '当天没有必做力量训练。'}</p>}
              {!!plan?.exercises.length && <div className="hero-meta"><span><Layers3 size={15} />{plan.exercises.length} 个动作</span><span>{recovery ? '可选 ' : '计划 '}{plannedGroupCount(plan.exercises)} 组</span>{completed.length > 0 && <span><Check size={15} />{completed.length} 次已保存训练</span>}</div>}
            </>}
            {mainSession ? <Button className="hero-button" onClick={() => showSession(mainSession)}>{draft ? <Play size={15} /> : <Check size={15} />}{draft ? '继续训练' : '查看训练记录'}<ArrowRight size={17} /></Button>
              : current && !historical && <Button className="hero-button" onClick={() => openPlan(current)}><Play size={15} />{live && current.type !== 'rest' && !day?.strengthRest ? '开始训练' : '查看当日安排'}<ArrowRight size={17} /></Button>}
          </div>
        </section>
        <Progress strength={strength} challenges={challenges} walk={walk} title={live ? '今日进度' : '当日进度'} />
      </div>
      {historical && <DayHistory data={data} date={date} openPlan={openSnapshot} openSession={openSession} openChallenge={openChallenge} openWalk={openWalk} />}
      {!historical && dateSessions.length > 1 && <div className="panel additional-sessions"><strong>当日会话</strong>{dateSessions.map((session) => <Button key={session.id} variant="outline" size="small" onClick={() => showSession(session)}>{session.plan.name} · {session.status === 'completed' ? '已保存' : '未完成'}</Button>)}</div>}

      <div className="today-grid lower-grid">
        <section className="panel challenge-panel" aria-labelledby="daily-title">
          <div className="panel-top"><div><h2 id="daily-title">每日挑战</h2><p>已登记 {dateLogs.length} 组{day?.challengeRest?.length ? ' · ' + day.challengeRest.length + ' 项主动休息' : ''}</p></div>
            <Button asChild variant="ghost" size="small" className="text-action"><a href="#challenges">全部挑战 <ChevronRight size={16} /></a></Button></div>
          <div className="daily-list">
            <QuickFeedback entry={quick} />
            {challengeRows.map(({ item, count, status, lastLabel, nextLabel }) => <div className="challenge-row challenge-overview-row" data-logged={count > 0} key={item.id}>
              <button type="button" className="challenge-link" onClick={() => openChallenge(item.id)} aria-label={'查看' + item.name + '详情'}>
                <span className="task-icon" data-motion={item.id}><ChallengeIcon id={item.id} size={25} /></span><span className="task-name"><strong>{item.name}</strong><small>{item.english}</small></span>
                {!historical && <span className="challenge-target"><span>单组</span> <strong>{item.target}</strong> {units[item.unit]}</span>}
              </button>
              <div className="overview-timing" data-waiting={status.tone === 'wait'}><span><b>上次</b> {lastLabel}</span>{!historical && <span><b>下次</b> {nextLabel}</span>}</div>
              <div className="overview-state"><strong>{count} 组</strong>{live && <span className={'state-tag challenge-state state-' + status.tone}>{status.label}</span>}</div>
              {live && <QuickEntry item={item} entry={quick} iconOnly />}
            </div>)}
          </div>
        </section>
        <div className="today-stack">
          <section className="panel walk-panel" aria-labelledby="walk-title">
            <div className="panel-top"><div className="icon-heading"><span className="icon-well walk-icon"><Mountain size={19} /></span><div><h2 id="walk-title">坡度走</h2><p>{dateWalks.length ? '实际合计 ' + Math.round(dateWalks.reduce((sum, log) => sum + log.durationSeconds, 0) / 60 * 10) / 10 + ' 分钟' : recovery ? '可选轻量有氧' : '有氧计划'}</p></div></div>
              <span className={'state-tag ' + (dateWalks.length ? 'state-done' : day?.walkRest ? 'state-rest' : '')}>{dateWalks.length ? dateWalks.length + ' 次已登记' : day?.walkRest ? '主动休息' : walkOptional ? '可选' : '待登记'}</span></div>
            {walkTarget ? <div className="walk-metrics"><div><strong>{walkTarget.minutes}</strong><span>目标分钟</span></div><div><strong>{walkTarget.inclinePercent}<sup>%</sup></strong><span>目标坡度</span></div><div><strong>{walkTarget.speedKph}</strong><span>目标 km/h</span></div></div> :
              <p className="empty-inline">此日期暂无记录。</p>}
            {lastWalk && <div className="walk-actual"><span>最近一次实测</span><strong>{Math.round(lastWalk.durationSeconds / 6) / 10} 分钟 · {lastWalk.inclinePercent}% · {lastWalk.speedKph} km/h</strong></div>}
            {(live || dateWalks.length > 0 || day?.walkRest) && <Button variant="outline" onClick={() => openWalk(walkTarget)} className="walk-button">{dateWalks.length || !live || day?.walkRest ? '查看坡度走' : '登记坡度走'}<ArrowRight size={16} /></Button>}
          </section>
          <section className="panel recovery-panel" aria-labelledby="recovery-title">
            <div className="icon-heading"><span className="icon-well recovery-icon"><HeartPulse size={19} /></span><div><h2 id="recovery-title">负荷与恢复</h2><p>{advice.length ? '按动作查看建议' : '灵活安排'}</p></div></div>
            {advice.length ? <ul className="recovery-list">{advice.map(({ item, recoveryAdvice }) => <li key={item.id}><strong>{item.name}</strong><p>{recoveryAdvice}</p></li>)}</ul> :
              <p>当前没有与计划负荷重叠的挑战。可按实际恢复情况安排。</p>}
            <a className="recovery-link" href="#challenges">查看动作负荷<ArrowDownRight size={15} /></a>
          </section>
        </div>
      </div>
    </div>
  )
}
