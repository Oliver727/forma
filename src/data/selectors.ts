import { defaultWalks } from './defaults'
import type { Data } from './database'
import { fromDateKey } from './format'
import type { Challenge, ChallengeLog, Movement, Plan, PlanSnapshot, Progression, WalkTarget } from './schema'

export function resolvePlan(data: Data, date: string) {
  const day = data.days.find((item) => item.date === date)
  return day?.assignmentId ? data.plans.find(({ id }) => id === day.assignmentId)
    : data.plans.find((plan) => plan.days.includes(fromDateKey(date).getDay()))
}

export function snapshot(plan: Plan, movements: Movement[]): PlanSnapshot {
  return {
    id: plan.id, name: plan.name, english: plan.english, type: plan.type, loadAreas: plan.loadAreas,
    exercises: plan.exercises.map((exercise) => {
      const movement = movements.find(({ id }) => id === exercise.movementId)
      if (!movement) throw new Error('动作库缺少计划使用的动作。')
      return { exercise, movement }
    }),
  }
}

export function walkDefaults(data: Data) {
  const entry = data.preferences.find(({ key }) => key === 'walkDefaults')
  return entry?.key === 'walkDefaults' ? entry.value : defaultWalks
}

export function resolveWalk(data: Data, plan?: Pick<Plan, 'type' | 'loadAreas'>): WalkTarget {
  const walks = walkDefaults(data)
  if (!plan || plan.type === 'rest') return walks.recovery
  return plan.loadAreas.includes('lower') ? walks.lower : walks.standard
}

export function progressionOffer(challenge: Challenge, logs: ChallengeLog[], history: Progression[]) {
  if (challenge.target >= challenge.milestoneMin) return undefined
  const latest = logs.filter((log) => log.challengeId === challenge.id).sort((a, b) => b.at - a.at)[0]
  const previous = history.filter((item) => item.challengeId === challenge.id).sort((a, b) => b.at - a.at)[0]
  if (!latest || (previous && latest.at <= previous.at) || latest.fatigue !== 'easy' ||
    latest.target !== challenge.target || latest.unit !== challenge.unit || latest.value === null || latest.value < challenge.target ||
    (latest.unit === 'sides' && (latest.right ?? 0) < challenge.target)) return undefined
  return { to: Math.min(challenge.target + challenge.step, challenge.milestoneMin), evidenceId: latest.id }
}
