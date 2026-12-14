import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { previousPerformances, readData, readSessionData, type Data } from '@/data/database'
import type { Page } from './navigation'
import type { Session } from '@/data/schema'

export function useTrainingData(page: Page, sessionId?: string) {
  const scope = page === 'trends' ? 'all' : page === 'today' ? 'drafts' : 'summary'
  const [snapshot, setSnapshot] = useState<{ scope: string; id?: string; data: Data }>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    const subscription = liveQuery(() => sessionId ? readSessionData(sessionId) : readData(scope)).subscribe({
      next: (data) => setSnapshot({ scope, id: sessionId, data }),
      error: (issue: unknown) => setError(issue instanceof Error ? issue.message : '无法读取本地训练数据。'),
    })
    return () => subscription.unsubscribe()
  }, [scope, sessionId])
  const data = snapshot?.scope === scope && snapshot.id === sessionId ? snapshot.data : undefined
  return { data, error }
}

export function usePreviousPerformances(session: Session) {
  const [results, setResults] = useState<Awaited<ReturnType<typeof previousPerformances>>>()
  // A session's movement snapshot is immutable. Keep this query independent of draft edits.
  const [movements] = useState(() => session.plan.exercises.map(({ movement }) => movement.id))
  useEffect(() => {
    const subscription = liveQuery(() => previousPerformances(session.startedAt, movements)).subscribe(setResults)
    return () => subscription.unsubscribe()
  }, [movements, session.startedAt])
  return results
}

export function useClock(active: boolean, deadline?: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    let timer: number
    const update = () => {
      const current = Date.now()
      setNow(current)
      const left = deadline === undefined ? 0 : deadline - current
      // Align ticks to whole remaining seconds, including the final deadline.
      window.clearTimeout(timer)
      timer = window.setTimeout(update, left > 0 ? (left % 1000 || 1000) : active ? 1000 : 30000)
    }
    update()
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pageshow', update)
    window.addEventListener('focus', update)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pageshow', update)
      window.removeEventListener('focus', update)
    }
  }, [active, deadline])
  return now
}
