import { useEffect, useState } from 'react'

const pages = ['today', 'training', 'challenges', 'trends', 'settings'] as const
export type Page = typeof pages[number]

function currentRoute() {
  const [segment, id] = window.location.hash.slice(1).split('/')
  const page = pages.find((candidate) => candidate === segment) ?? 'today'
  if (page === 'training' && id) {
    try { return { page, sessionId: decodeURIComponent(id) } } catch { /* Ignore a malformed deep link. */ }
  }
  return { page, sessionId: undefined }
}

export function useRoute() {
  const [route, setRoute] = useState(currentRoute)
  useEffect(() => {
    const onHashChange = () => {
      setRoute(currentRoute())
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  return route
}

export function useCurrentDate() {
  const [date, setDate] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setDate(new Date())
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return date
}
