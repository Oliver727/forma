import type { Challenge, Exercise, Movement, Plan, Unit, WalkDefaults } from './schema'

const movements: Movement[] = []

function movement(id: string, name: string, english: string, difficulty = '') {
  movements.push({ id, name, english, difficulty })
  return id
}

const pull = movement('pull-up', '引体向上', 'Pull-up')
const push = movement('push-up', '俯卧撑', 'Push-up')
const row = movement('backpack-row', '书包单臂划船', 'One-arm backpack row')
const lateral = movement('lateral-raise', '侧平举', 'Lateral raise')
const curl = movement('biceps-curl', '弯举', 'Biceps curl')
const extension = movement('triceps-extension', '过头臂屈伸', 'Overhead triceps extension')
const crunch = movement('reverse-crunch', '反向卷腹', 'Reverse crunch')
const squat = movement('backpack-squat', '背包深蹲', 'Backpack squat')
const rdl = movement('single-leg-rdl', '单腿罗马尼亚硬拉', 'Single-leg RDL')
const lunge = movement('reverse-lunge', '后撤步弓步', 'Reverse lunge')
const calf = movement('single-leg-calf-raise', '单腿提踵', 'Single-leg calf raise')
const mobility = movement('mobility', '活动度练习', 'Mobility practice')
const spacedPull = movement('spaced-pull-up', '分散式单个引体向上', 'Spaced single pull-up')
const press = movement('overhead-press', '单臂推举', 'Overhead press')
const inclinePush = movement('incline-push-up', '上斜俯卧撑', 'Incline push-up')
const fly = movement('reverse-fly', '俯身飞鸟', 'Reverse fly')
const lean = movement('lean-away-raise', '侧倾侧平举', 'Lean-away raise')
const closePush = movement('close-grip-push-up', '窄距俯卧撑', 'Close-grip push-up')
const hammer = movement('hammer-curl', '锤式弯举', 'Hammer curl')
const sidePlank = movement('side-plank', '侧桥', 'Side plank')
const split = movement('split-squat', '保加利亚分腿蹲', 'Bulgarian split squat')
const bridge = movement('single-leg-bridge', '单腿臀桥', 'Single-leg glute bridge')
const legCurl = movement('sliding-leg-curl', '滑动腿弯举', 'Sliding leg curl')
const plank = movement('plank', '平板支撑', 'Plank')

// Starting points for the built-in plans. Existing plans change only after preview.
export const suggestedRest: ReadonlyMap<string, number> = new Map([
  [pull, 180], [spacedPull, 180], [squat, 150], [split, 150], [rdl, 150],
  [push, 120], [inclinePush, 120], [press, 120], [row, 120], [lunge, 120],
  [closePush, 120], [hammer, 120], [bridge, 90], [legCurl, 90],
  [curl, 90], [extension, 90], [lateral, 75], [lean, 75], [fly, 75], [calf, 75],
  [crunch, 60], [plank, 60], [sidePlank, 60], [mobility, 0],
])

export const restPresets = [60, 75, 90, 120, 150, 180]

function exercise(movementId: string, sets: number, min: number | null, max: number | null, options: Partial<Exercise> = {}): Exercise {
  return { id: movementId, movementId, sets, unit: 'reps', min, max, weightKg: 0, restSeconds: suggestedRest.get(movementId) ?? 90, unilateral: false, superset: '', note: '', ...options }
}

const activeMobility = [
  exercise(mobility, 1, 900, 900, { unit: 'seconds', restSeconds: 0 }),
  exercise(spacedPull, 3, 1, 1, { note: '非力竭；允许根据恢复情况减少。' }),
]

export const defaultPlans: Plan[] = [
  { id: 'upper-a', name: '上肢 A', english: 'Upper Body A', type: 'strength', days: [1], loadAreas: ['upper'], exercises: [
    exercise(pull, 5, 1, 2, { note: '3 秒离心，严格动作。' }),
    exercise(push, 4, 8, 12, { note: '上斜。' }),
    exercise(row, 3, 8, 12, { unit: 'sides', unilateral: true, weightKg: 10 }),
    exercise(lateral, 3, 12, 20, { weightKg: 5 }),
    exercise(curl, 3, 10, 15, { weightKg: 5, superset: 'A' }),
    exercise(extension, 3, 10, 15, { weightKg: 5, superset: 'A' }),
    exercise(crunch, 3, 10, 15),
  ] },
  { id: 'lower-a', name: '下肢 A', english: 'Lower Body A', type: 'strength', days: [2], loadAreas: ['lower'], exercises: [
    exercise(squat, 3, 10, 15, { weightKg: 10, note: '3 秒离心。' }),
    exercise(rdl, 3, 8, 12, { unit: 'sides', unilateral: true, weightKg: 10 }),
    exercise(lunge, 2, 10, 10, { unit: 'sides', unilateral: true }),
    exercise(calf, 3, 10, 15, { unit: 'sides', unilateral: true, note: '台阶训练。' }),
  ] },
  { id: 'mobility', name: '活动度训练', english: 'Mobility', type: 'mobility', days: [3, 6], loadAreas: [], exercises: activeMobility },
  { id: 'upper-b', name: '上肢 B', english: 'Upper Body B', type: 'strength', days: [4], loadAreas: ['upper'], exercises: [
    exercise(press, 3, 10, 15, { unit: 'sides', unilateral: true, weightKg: 5, note: '3 秒离心。' }),
    exercise(row, 3, 10, 15, { unit: 'sides', unilateral: true, weightKg: 10 }),
    exercise(inclinePush, 3, 8, 12, { note: '3 秒离心。' }),
    exercise(fly, 3, 15, 20, { weightKg: 5 }),
    exercise(lean, 3, 12, 20, { unit: 'sides', unilateral: true, weightKg: 5 }),
    exercise(closePush, 3, 6, 12, { superset: 'A' }),
    exercise(hammer, 3, 10, 15, { weightKg: 5, superset: 'A' }),
    exercise(sidePlank, 2, null, null, { unit: 'seconds', unilateral: true }),
  ] },
  { id: 'lower-b', name: '下肢 B', english: 'Lower Body B', type: 'strength', days: [5], loadAreas: ['lower'], exercises: [
    exercise(split, 3, 8, 12, { unit: 'sides', unilateral: true }),
    exercise(bridge, 3, 10, 15, { unit: 'sides', unilateral: true }),
    exercise(legCurl, 3, 6, 10, { note: '双腿。' }),
    exercise(plank, 3, 30, 60, { unit: 'seconds' }),
  ] },
  { id: 'recovery', name: '主动恢复日', english: 'Active Recovery', type: 'rest', days: [0], loadAreas: [], exercises: [
    exercise(mobility, 1, null, null, { unit: 'seconds', restSeconds: 0, note: '选做，轻量活动，时长自定。' }),
  ] },
]

function challenge(id: string, name: string, english: string, unit: Unit, load: Challenge['load'],
  target: number, step: number, milestoneMin: number, milestoneMax = milestoneMin): Challenge {
  return { id, name, english, unit, load, target, step, milestoneMin, milestoneMax, intervalHours: 6, plannedSets: 0 }
}

export const defaultChallenges = [
  challenge('push-up', '俯卧撑', 'Push-up', 'reps', 'upper', 5, 1, 30),
  challenge('plank', '平板支撑', 'Plank', 'seconds', 'core', 30, 5, 90, 120),
  challenge('dead-bug', '死虫式', 'Dead Bug', 'sides', 'core', 6, 1, 15),
  challenge('squat', '徒手深蹲', 'Bodyweight Squat', 'reps', 'lower', 15, 2, 40),
  challenge('hang', '单杠悬垂', 'Dead Hang', 'seconds', 'upper', 15, 5, 60),
  challenge('calf-raise', '站姿提踵', 'Standing Calf Raise', 'reps', 'lower', 15, 2, 40),
]

export const defaultWalks: WalkDefaults = {
  standard: { speedKph: 3, inclinePercent: 12, minutes: 60 },
  lower: { speedKph: 3, inclinePercent: 9, minutes: 40 },
  recovery: { speedKph: 3, inclinePercent: 0, minutes: 20 },
}

export { movements as defaultMovements }
