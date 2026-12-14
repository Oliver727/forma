import type { Session, StrengthSet } from './schema'

// A round is defined by the actual rows, including added or removed sets.
// Keep the plan order even when the user logs the movements in reverse.
export function restRound(session: Session, rows: StrengthSet[], set: StrengthSet) {
  const plan = session.plan.exercises
  const group = plan.find(({ exercise }) => exercise.id === set.exerciseId)?.exercise.superset
  const members = plan.filter(({ exercise }) => group ? exercise.superset === group : exercise.id === set.exerciseId)
  const ids = new Set(members.map(({ exercise }) => exercise.id))
  const round = rows.filter(row => row.round === set.round && ids.has(row.exerciseId))
  const last = members.filter(({ exercise }) => round.some(row => row.exerciseId === exercise.id)).at(-1)
  return {
    planSeconds: last?.exercise.restSeconds ?? 90,
    complete: round.every(row => row.completedAt !== undefined),
    sameRound: round.some(row => row.id !== set.id && row.completedAt !== undefined),
  }
}
