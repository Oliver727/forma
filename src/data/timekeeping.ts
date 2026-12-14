import type { Session, Stopwatch, Timer } from './schema'

export function elapsedMilliseconds(timer: Stopwatch | undefined, now: number) {
  if (!timer) return 0
  return timer.elapsedMs + (timer.runningSince === undefined ? 0 : Math.max(0, now - timer.runningSince))
}

export function elapsedSeconds(timer: Stopwatch | undefined, now: number) {
  return Math.floor(elapsedMilliseconds(timer, now) / 1000)
}

export function freezeStopwatch(timer: Stopwatch, now: number): Stopwatch {
  return { id: timer.id, elapsedMs: elapsedMilliseconds(timer, now) }
}

export function remainingMilliseconds(timer: Timer, now: number) {
  const saved = timer.remainingMs ?? timer.remaining * 1000
  // A render may use the clock tick preceding the transaction that started the timer.
  return timer.deadline === undefined ? saved : Math.min(saved, Math.max(0, timer.deadline - now))
}

export function countdown(milliseconds: number, deadline?: number): Timer {
  return { remaining: Math.ceil(milliseconds / 1000), remainingMs: milliseconds, deadline: milliseconds ? deadline : undefined }
}

export function startRest(seconds: number, now: number, sourceSetId?: string): Timer | null {
  if (!seconds) return null
  return { ...countdown(seconds * 1000, now + seconds * 1000), durationSeconds: seconds, sourceSetId }
}

export function pauseRest(timer: Timer | null, now: number, withSession = false): Timer | null {
  if (!timer || timer.deadline === undefined) return timer
  const ms = remainingMilliseconds(timer, now)
  return ms ? { ...timer, ...countdown(ms), resumeWithSession: withSession } : null
}

export function resumeRest(timer: Timer | null, now: number): Timer | null {
  if (!timer || timer.deadline !== undefined) return timer
  const ms = remainingMilliseconds(timer, now)
  return ms ? { ...timer, ...countdown(ms, now + ms), resumeWithSession: undefined } : null
}

export type RestAction = { type: 'pause' | 'resume' | 'skip' | 'plan' }
  | { type: 'adjust'; delta: 15 | -15 }
  | { type: 'set'; current: boolean; seconds: number; scope: 'once' | 'session' }

export function changeRest(session: Session, action: RestAction, now: number): Session {
  const { rest } = session
  if (session.status === 'completed') return session
  const ms = rest ? remainingMilliseconds(rest, now) : 0
  switch (action.type) {
    case 'skip': return { ...session, rest: null }
    case 'pause': return { ...session, rest: pauseRest(rest, now) }
    case 'resume': return session.status === 'active' ? { ...session, rest: resumeRest(rest, now) } : session
    case 'plan': return { ...session, restDefault: undefined, nextRestSeconds: undefined }
    case 'adjust': {
      if (!rest || !ms) return session
      const time = Math.max(0, Math.min(3600000, ms + action.delta * 1000))
      const deadline = rest.deadline === undefined ? undefined : now + time
      const duration = Math.max(Math.ceil(time / 1000), Math.min(3600, (rest.durationSeconds ?? rest.remaining) + action.delta))
      return { ...session, rest: time ? { ...rest, ...countdown(time, deadline), durationSeconds: duration } : null }
    }
    case 'set': {
      const { seconds, scope } = action
      if (action.current !== Boolean(ms)) throw new Error('休息状态已变化，请关闭后重新设置。')
      if (!Number.isInteger(seconds) || seconds < 0 || seconds > 3600) throw new Error('请输入 0 至 3600 之间的整数秒数。')
      const defaults = {
        restDefault: scope === 'session' ? seconds : session.restDefault,
        nextRestSeconds: scope === 'once' && !ms ? seconds : undefined,
      }
      if (!rest || !ms) return { ...session, ...defaults, rest: null }
      const updated = startRest(seconds, now, rest.sourceSetId)
      return { ...session, ...defaults, rest: rest.deadline === undefined
        ? pauseRest(updated, now, rest.resumeWithSession) : updated }
    }
  }
}
