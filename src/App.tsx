import { lazy, Suspense, useState } from 'react'
import { Shell } from '@/components/shell'
import { BackupDialog, SettingsInfo } from '@/components/settings-dialog'
import { ChallengeDetail, ChallengeSettings } from '@/components/challenge-detail'
import { HistoryCalendar } from '@/components/history-calendar'
import { ExcelDialog } from '@/components/excel-dialog'
import { PlanDetail, ScheduleDialog } from '@/components/plan-detail'
import { PlanEditor } from '@/components/plan-editor'
import { WalkDialog, WalkSettings } from '@/components/walk-dialog'
import { dateKey } from '@/data/format'
import { changeStopwatch, challengeTimerId } from '@/data/activity-timers'
import { waitForLocalWrites } from '@/data/database'
import { saveChallengeLog, startSession } from '@/data/records'
import type { PlanSnapshot, WalkTarget } from '@/data/schema'
import { resolvePlan, snapshot, walkDefaults } from '@/data/selectors'
import { useCurrentDate, useRoute, type Page } from '@/lib/navigation'
import { usePwa } from '@/lib/pwa'
import { useTheme } from '@/lib/theme'
import { useTrainingData } from '@/lib/training-data'
import { Challenges } from '@/pages/challenges'
import { SessionPage } from '@/pages/session'
import { Settings, type SettingsAction } from '@/pages/settings'
import { Today } from '@/pages/today'
import { Training } from '@/pages/training'

const Trends = lazy(() => import('@/pages/trends'))

type Modal = { type: 'day'; date: string } | { type: 'walk'; date: string; target?: WalkTarget } |
  { type: 'calendar' } | { type: 'snapshot'; plan: PlanSnapshot; date: string } |
  { type: 'plan'; id: string; date: string } | { type: 'edit-plan'; id: string } |
  { type: 'challenge'; id: string; date: string } | { type: 'challenge-settings'; id: string; reduce?: boolean } |
  { type: SettingsAction }

export function App() {
  const { page, sessionId } = useRoute()
  const today = dateKey(useCurrentDate())
  const { data, error } = useTrainingData(page, sessionId)
  const { theme, setTheme, themeError } = useTheme()
  const pwa = usePwa()
  const [selectedDate, setDate] = useState<string>()
  const [openRecord, setRecord] = useState<{ id: string; origin: Page }>()
  const [modal, setModal] = useState<Modal | null>(null)
  const date = selectedDate ?? today
  const active = data?.sessions.find(({ status }) => status !== 'completed')
  const todayPlan = data && resolvePlan(data, today)
  const session = sessionId ? data?.sessions.find(({ id }) => sessionId === id) : undefined

  function go(to: Page, id?: string) {
    const hash = '#' + to + (id ? '/' + encodeURIComponent(id) : '')
    if (window.location.hash !== hash) window.location.assign(hash)
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function openSession(id: string, origin: Page) {
    setRecord({ id, origin })
    go('training', id)
  }

  function openSettings(type: SettingsAction) {
    if (type === 'install' && !pwa.installed) {
      void pwa.install().then((prompted) => { if (!prompted) setModal({ type }) })
    } else setModal({ type })
  }

  async function quickChallenge(id: string) {
    const item = data?.challenges.find((item) => item.id === id)
    if (!item) return
    if (item.unit === 'seconds') {
      await changeStopwatch(challengeTimerId(id), 'start')
      setModal({ type: 'challenge', id, date: today })
    } else {
      const receipt = await saveChallengeLog({ challengeId: id, localDate: today, value: item.target }, { quick: true })
      return receipt && { ...receipt, name: item.name }
    }
  }

  function renderModal() {
    if (!modal || !data) return null
    const close = () => setModal(null)
    switch (modal.type) {
      case 'calendar':
        return <HistoryCalendar date={date} today={today} data={data} select={(day) => setDate(day === today ? undefined : day)} close={close} />
      case 'snapshot':
        return <PlanDetail plan={modal.plan} date={modal.date} close={close} />
      case 'day':
        return <ScheduleDialog date={modal.date} assignment={data.days.find(({ date }) => date === modal.date)?.assignmentId} plans={data.plans} close={close} />
      case 'plan': {
        const plan = data.plans.find(({ id }) => modal.id === id)
        if (!plan) return null
        const planSnapshot = snapshot(plan, data.movements)
        return <PlanDetail plan={planSnapshot} date={modal.date} canLog={modal.date === today}
          rested={Boolean(data.days.find(({ date }) => date === modal.date)?.strengthRest)} close={close}
          edit={() => setModal({ type: 'edit-plan', id: plan.id })} start={async () => {
            const id = await startSession(plan.id, modal.date)
            close()
            openSession(id, page)
          }} />
      }
      case 'edit-plan': {
        const plan = data.plans.find(({ id }) => modal.id === id)
        return plan && <PlanEditor key={plan.id} plan={plan} library={data.movements} close={close} />
      }
      case 'walk':
        return <WalkDialog key={modal.date} date={modal.date} today={modal.date === today} target={modal.target}
          rested={Boolean(data.days.find(({ date }) => date === modal.date)?.walkRest)} entries={data.walks.filter(({ localDate }) => localDate === modal.date)} close={close} />
      case 'challenge': {
        const item = data.challenges.find(({ id }) => modal.id === id)
        const loadPlan = modal.date === today ? (data.days.find(({ date }) => date === today)?.strengthPlan ?? todayPlan) : undefined
        return item && <ChallengeDetail key={item.id} item={item} date={modal.date} today={modal.date === today} data={data} close={close}
          advise={Boolean(loadPlan?.loadAreas.includes(item.load))} configure={(reduce) => setModal({ type: 'challenge-settings', id: item.id, reduce })} />
      }
      case 'challenge-settings': {
        const item = data.challenges.find(({ id }) => modal.id === id)
        return item && <ChallengeSettings key={item.id} item={item} reduce={modal.reduce} close={close} />
      }
      case 'backup':
        return <BackupDialog close={close} />
      case 'excel':
        return <ExcelDialog data={data} today={today} close={close} />
      case 'walk-defaults':
        return <WalkSettings defaults={walkDefaults(data)} close={close} />
      case 'install':
      case 'version':
        return <SettingsInfo mode={modal.type} {...pwa} activeTraining={active?.status === 'active'} update={async () => {
          await waitForLocalWrites()
          await pwa.updateServiceWorker()
        }} close={close} />
    }
  }

  return <Shell page={page} theme={theme} setTheme={setTheme} showUpdate={pwa.needRefresh} update={() => setModal({ type: 'version' })}>
    {themeError && <p role="alert" className="form-error">主题未能保存，请重试。</p>}
    {error && <p role="alert" className="form-error">无法读取本地数据。{error}</p>}
    {!data && !error && <p className="muted" role="status">正在加载本地训练数据…</p>}
    {data && <>
      {page === 'today' && <Today data={data} date={date} today={today} select={(day) => setDate(day === today ? undefined : day)}
        openPlan={(plan) => setModal({ type: 'plan', id: plan.id, date })} openSession={(id) => openSession(id, 'today')}
        openChallenge={(id) => setModal({ type: 'challenge', id, date })} openWalk={(target) => setModal({ type: 'walk', date, target })} editDay={() => setModal({ type: 'day', date })}
        openCalendar={() => setModal({ type: 'calendar' })} openSnapshot={(plan) => setModal({ type: 'snapshot', plan, date })} quickChallenge={quickChallenge} />}
      {page === 'training' && (session ? <SessionPage key={session.id} session={session} data={data} editPlan={() => setModal({ type: 'edit-plan', id: session.planId })}
        back={() => { const origin = openRecord?.id === session.id ? openRecord.origin : 'training'; setRecord(undefined); go(origin) }} /> :
        <Training data={data} today={today} todayPlanId={todayPlan?.id} active={active} openSession={(id) => openSession(id, 'training')}
          start={async (plan) => openSession(await startSession(plan.id, today), 'training')}
          openPlan={(plan, date) => setModal({ type: 'plan', id: plan.id, date })} editPlan={(plan) => setModal({ type: 'edit-plan', id: plan.id })} />)}
      {page === 'challenges' && <Challenges date={today} data={data} plan={todayPlan} quickChallenge={quickChallenge} open={(id) => setModal({ type: 'challenge', id, date: today })} configure={(id) => setModal({ type: 'challenge-settings', id })} />}
      {page === 'trends' && <Suspense fallback={<p className="muted" role="status">正在加载趋势…</p>}><Trends data={data} today={today}
        open={(id) => openSession(id, 'trends')} selectDay={(day) => { setDate(day === today ? undefined : day); go('today') }} /></Suspense>}
      {page === 'settings' && <Settings theme={theme} setTheme={setTheme} installed={pwa.installed} open={openSettings} />}
      {renderModal()}
    </>}
  </Shell>
}
