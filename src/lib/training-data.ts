import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { readData, type Data } from '@/data/database'

export function useTrainingData() {
  const [data, setData] = useState<Data>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    const subscription = liveQuery(readData).subscribe({
      next: setData,
      error: (issue: unknown) => setError(issue instanceof Error ? issue.message : '无法读取本地训练数据。'),
    })
    return () => subscription.unsubscribe()
  }, [])
  return { data, error }
}

export function useClock(active: boolean) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const timer = window.setInterval(update, active ? 1000 : 30000)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pageshow', update)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pageshow', update)
      window.removeEventListener('focus', update)
    }
  }, [active])
  return now
}
