import type { Stopwatch, Timer } from './schema'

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
  return timer.deadline === undefined ? timer.remainingMs ?? timer.remaining * 1000 : Math.max(0, timer.deadline - now)
}

export function countdown(milliseconds: number, deadline?: number): Timer {
  return { remaining: Math.ceil(milliseconds / 1000), remainingMs: milliseconds, deadline: milliseconds ? deadline : undefined }
}
