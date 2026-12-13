import assert from 'node:assert/strict'
import { test } from 'node:test'
import { strFromU8, unzipSync } from 'fflate'
import { defaultChallenges, defaultPlans, defaultWalks } from '../src/data/defaults.ts'
import { countdown, elapsedMilliseconds, elapsedSeconds, freezeStopwatch, remainingMilliseconds } from '../src/data/timekeeping.ts'
import { packWorkbook } from '../src/data/xlsx.ts'

test('default plans match each weekday, movement, range, weight and side', () => {
  const expected = [
    ['upper-a', [1], [
      ['pull-up', 5, 1, 2, 0], ['push-up', 4, 8, 12, 0], ['backpack-row', 3, 8, 12, 10, true],
      ['lateral-raise', 3, 12, 20, 5], ['biceps-curl', 3, 10, 15, 5, false, 'A'],
      ['triceps-extension', 3, 10, 15, 5, false, 'A'], ['reverse-crunch', 3, 10, 15, 0],
    ]],
    ['lower-a', [2], [
      ['backpack-squat', 3, 10, 15, 10], ['single-leg-rdl', 3, 8, 12, 10, true],
      ['reverse-lunge', 2, 10, 10, 0, true], ['single-leg-calf-raise', 3, 10, 15, 0, true],
    ]],
    ['mobility', [3, 6], [['mobility', 1, 900, 900, 0, false, '', 'seconds'], ['spaced-pull-up', 3, 1, 1, 0]]],
    ['upper-b', [4], [
      ['overhead-press', 3, 10, 15, 5, true], ['backpack-row', 3, 10, 15, 10, true], ['incline-push-up', 3, 8, 12, 0],
      ['reverse-fly', 3, 15, 20, 5], ['lean-away-raise', 3, 12, 20, 5, true], ['close-grip-push-up', 3, 6, 12, 0, false, 'A'],
      ['hammer-curl', 3, 10, 15, 5, false, 'A'], ['side-plank', 2, null, null, 0, true, '', 'seconds'],
    ]],
    ['lower-b', [5], [
      ['split-squat', 3, 8, 12, 0, true], ['single-leg-bridge', 3, 10, 15, 0, true], ['sliding-leg-curl', 3, 6, 10, 0],
      ['plank', 3, 30, 60, 0, false, '', 'seconds'],
    ]],
    ['recovery', [0], [['mobility', 1, null, null, 0, false, '', 'seconds']]],
  ]
  for (const [id, days, exercises] of expected) {
    const plan = defaultPlans.find((item) => item.id === id)
    assert.deepEqual(plan.days, days)
    assert.deepEqual(plan.exercises.map((item) => [item.movementId, item.sets, item.min, item.max, item.weightKg,
      item.unilateral, item.superset, item.unit]), exercises.map(([move, sets, min, max, weight, unilateral = false, supergroup = '', unit = unilateral ? 'sides' : 'reps']) =>
      [move, sets, min, max, weight, unilateral, supergroup, unit]))
  }
  const notes = defaultPlans.flatMap(({ exercises }) => exercises)
  for (const id of ['pull-up', 'backpack-squat', 'overhead-press', 'incline-push-up']) {
    assert.match(notes.find(({ movementId }) => movementId === id).note, /3 秒离心/)
  }
  assert.match(notes.find(({ movementId }) => movementId === 'pull-up').note, /严格/)
  assert.match(notes.find(({ movementId }) => movementId === 'push-up').note, /上斜/)
  assert.match(notes.find(({ movementId }) => movementId === 'single-leg-calf-raise').note, /台阶/)
  assert.match(notes.find(({ movementId }) => movementId === 'sliding-leg-curl').note, /双腿/)
  assert.match(notes.find(({ movementId }) => movementId === 'spaced-pull-up').note, /非力竭.*减少/)
})

test('six default challenges and three walk targets', () => {
  assert.deepEqual(defaultChallenges.map(({ id, unit, target, step, milestoneMin, milestoneMax, intervalHours, plannedSets }) =>
    [id, unit, target, step, milestoneMin, milestoneMax, intervalHours, plannedSets]), [
    ['push-up', 'reps', 5, 1, 30, 30, 6, 0], ['plank', 'seconds', 30, 5, 90, 120, 6, 0],
    ['dead-bug', 'sides', 6, 1, 15, 15, 6, 0], ['squat', 'reps', 15, 2, 40, 40, 6, 0],
    ['hang', 'seconds', 15, 5, 60, 60, 6, 0], ['calf-raise', 'reps', 15, 2, 40, 40, 6, 0],
  ])
  assert.deepEqual(defaultWalks, {
    standard: { speedKph: 3, inclinePercent: 12, minutes: 60 },
    lower: { speedKph: 3, inclinePercent: 9, minutes: 40 },
    recovery: { speedKph: 3, inclinePercent: 0, minutes: 20 },
  })
})

test('stopwatch and countdown retain fractions and derive time without timer ticks', () => {
  const initial = { id: 'challenge:plank', elapsedMs: 0, runningSince: 1000 }
  const paused = freezeStopwatch(initial, 3799)
  assert.equal(elapsedMilliseconds(paused, 60000), 2799)
  const resumed = { ...paused, runningSince: 60000 }
  assert.equal(elapsedSeconds(resumed, 60400), 3)
  assert.equal(elapsedMilliseconds(resumed, 59000), 2799)
  assert.equal(remainingMilliseconds({ remaining: 90, deadline: 91000 }, 1800), 89200)
  const rest = countdown(89200)
  assert.equal(rest.remaining, 90)
  assert.equal(remainingMilliseconds(rest, 60000), 89200)
  const resumedRest = countdown(89200, 149200)
  assert.equal(remainingMilliseconds(resumedRest, 60600), 88600)
  assert.equal(remainingMilliseconds(resumedRest, 180000), 0)
})

test('spreadsheet strings remain literal text and OOXML includes print and view controls', () => {
  const output = packWorkbook([{ title: '训练计划', columns: [['备注', 30], ['实际次数', 14]], rows: [['=9<10&"文本"', 7]] }])
  const entries = unzipSync(output)
  const sheet = strFromU8(entries['xl/worksheets/sheet1.xml'])
  assert.match(sheet, /t="inlineStr"><is><t xml:space="preserve">=9&lt;10&amp;&quot;文本&quot;/)
  assert.match(sheet, /<v>7<\/v>/)
  assert.doesNotMatch(sheet, /<f[\s>]/)
  assert.match(sheet, /state="frozen"/)
  assert.match(sheet, /paperSize="9"/)
  assert.match(sheet, /autoFilter ref="A1:B2"/)
  assert.match(strFromU8(entries['xl/workbook.xml']), /_xlnm.Print_Titles/)
})
