import { db } from './database'
import { strengthSetSchema, type Preference, type Stopwatch } from './schema'
import { elapsedSeconds, freezeStopwatch } from './timekeeping'

export function timersFrom(preferences: Preference[]) {
  const entry = preferences.find((item) => item.key === 'stopwatches')
  return entry?.key === 'stopwatches' ? entry.value : []
}

async function readStopwatches() {
  const entry = await db.preferences.get('stopwatches')
  return entry?.key === 'stopwatches' ? entry.value : []
}

async function storeStopwatches(timers: Stopwatch[]) {
  if (timers.length) await db.preferences.put({ key: 'stopwatches', value: timers })
  else await db.preferences.delete('stopwatches')
}

export const challengeTimerId = (id: string) => 'challenge:' + id
export const setTimerId = (id: string) => 'set:' + id

// Freeze the timer and its draft in the same transaction. Already paused
// timers may have a manual correction that a session pause must preserve.
async function pauseStopwatch(timer: Stopwatch, now: number) {
  if (timer.runningSince === undefined) return timer
  const paused = freezeStopwatch(timer, now)
  if (timer.id.startsWith('set:')) {
    const seconds = strengthSetSchema.shape.seconds.safeParse(elapsedSeconds(paused, now))
    await db.strengthSets.update(timer.id.slice(4), { seconds: seconds.data })
  }
  return paused
}

export function changeStopwatch(id: string, action: 'toggle' | 'start' | 'reset') {
  const now = Date.now()
  return db.transaction('rw', db.preferences, db.strengthSets, db.strengthSessions, async () => {
    const timers = await readStopwatches()
    const current = timers.find((timer) => timer.id === id)
    const other = timers.filter((timer) => timer.id !== id)
    if (action === 'reset') { await storeStopwatches(other); return undefined }
    if (action === 'start' && current?.runningSince !== undefined) return current
    if (id.startsWith('set:')) {
      const set = await db.strengthSets.get(id.slice(4))
      const session = set && await db.strengthSessions.get(set.sessionId)
      if (!set || set.completedAt !== undefined || session?.status !== 'active') throw new Error('请在进行中的训练组计时。')
      if (current?.runningSince === undefined && other.some((timer) => timer.id.startsWith('set:') && timer.runningSince !== undefined)) {
        throw new Error('请先结束或暂停另一组的计时。')
      }
    }
    const next = current?.runningSince !== undefined ? await pauseStopwatch(current, now) : { id, elapsedMs: current?.elapsedMs ?? 0, runningSince: now }
    await storeStopwatches([...other, next])
    return next
  })
}

// Call within the transaction that saves or removes the corresponding record.
export async function consumeStopwatch(id: string, now: number) {
  const timers = await readStopwatches()
  const current = timers.find((timer) => timer.id === id)
  if (current) await storeStopwatches(timers.filter((timer) => timer.id !== id))
  return current ? elapsedSeconds(current, now) : undefined
}

export async function updateSessionStopwatches(setIds: string[], mode: 'freeze' | 'discard', now: number) {
  const tracked = new Set(setIds.map(setTimerId))
  const timers = await readStopwatches()
  if (!timers.some((timer) => tracked.has(timer.id))) return
  const next = mode === 'discard'
    ? timers.filter((timer) => !tracked.has(timer.id))
    : await Promise.all(timers.map((timer) => tracked.has(timer.id) ? pauseStopwatch(timer, now) : timer))
  await storeStopwatches(next)
}
