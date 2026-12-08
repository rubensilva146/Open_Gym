import { describe, expect, it } from 'vitest'
import { smartRestSec, stepsOn, withSteps, stepGoalOf, activeRestFor, ACTIVE_REST, checklistOn, habitsOf, withHabitDone, quickWorkout, strengthTest, lastTest, makeRoutine } from './habits.js'
import { EXIDX } from './exercises.js'

describe('smart rest', () => {
  it('rests longer after a heavy set, shorter after a light one', () => {
    expect(smartRestSec(120, { r: 5 })).toBe(150)
    expect(smartRestSec(120, { r: 8, rir: 1 })).toBe(150)
    expect(smartRestSec(120, { r: 8, rpe: 9.5 })).toBe(150)
    expect(smartRestSec(120, { r: 15 })).toBe(90)
    expect(smartRestSec(120, { r: 15, rir: 0 })).toBe(150)
    expect(smartRestSec(120, { r: 8 })).toBe(120)
    expect(smartRestSec(0, { r: 3 })).toBe(0)
    expect(smartRestSec(20, { r: 15 })).toBe(15)
  })
})

describe('steps and active rest', () => {
  it('takes the larger of typed and counted steps', () => {
    const S = { steps: withSteps({}, '2026-12-08', 4000, 1), stepGoal: 9000 }
    expect(stepsOn(S, '2026-12-08', 6500)).toBe(6500)
    expect(stepsOn(S, '2026-12-08', 0)).toBe(4000)
    expect(stepGoalOf(S)).toBe(9000)
    expect(stepGoalOf({})).toBe(0)
  })
  it('suggests a different easy session each day', () => {
    const a = activeRestFor('2026-12-08'), b = activeRestFor('2026-12-09')
    expect(ACTIVE_REST).toContain(a)
    expect(a).not.toBe(b)
  })
})

describe('the checklist', () => {
  const base = { routines: [], week: {}, dayPlan: {}, workouts: [], stepGoal: 8000, steps: { '2026-12-08': { n: 9000, _ts: 1 } },
    habits: { h1: { name: 'Read', _ts: 1 }, h2: { _ts: 2 } }, nutritionGoals: { p: 100, water: 2000 },
    foodLog: { a: { d: '2026-12-08', meal: 'lunch', name: 'x', unit: 'g', amount: 100, per: { kcal: 100, p: 120, c: 0, f: 0 }, _ts: 1 } } }
  it('ticks off what was logged', () => {
    const S = { ...base, habitLog: withHabitDone({}, '2026-12-08', 'h1', true, 1) }
    const list = checklistOn(S, '2026-12-08', { nutrition: true })
    expect(list.map(x => [x.id, x.done])).toEqual([['rest', false], ['protein', true], ['water', false], ['steps', true], ['h:h1', true]])
    expect(habitsOf(S)).toEqual([{ id: 'h1', name: 'Read' }])
    expect(checklistOn(S, '2026-12-08').map(x => x.id)).toEqual(['rest', 'steps', 'h:h1'])
  })
  it('asks to train on a planned day', () => {
    const S = { ...base, trainingPlan: { p: { kind: 'run', days: [2], title: 'Run', _ts: 1 } } }
    expect(checklistOn(S, '2026-12-08')[0]).toMatchObject({ id: 'train', done: false })
  })
})

describe('quick workout and strength test', () => {
  it('makes a session from real exercises', () => {
    for (const equip of ['bodyweight', 'dumbbells', 'gym']) for (const focus of ['full', 'upper', 'lower']) for (const minutes of [15, 30, 45, 60]) {
      const ex = quickWorkout({ minutes, equip, focus, seed: 3 })
      expect(ex.length).toBeGreaterThanOrEqual(3)
      for (const x of ex) expect(EXIDX[x.id], x.id).toBeTruthy()
      expect(new Set(ex.map(x => x.id)).size).toBe(ex.length)
    }
    expect(quickWorkout({ seed: 1 })).not.toEqual(quickWorkout({ seed: 2 }))
  })
  it('tests at 85% and remembers when', () => {
    const S = { unit: 'kg', workouts: [{ d: '2026-11-01', routineIds: ['strength-test'], entries: [{ id: '0025', sets: [{ w: 100, r: 1, done: true }] }] }] }
    expect(strengthTest(S, ['0025', 'nope'])).toEqual([{ id: '0025', sets: 1, reps: 5, weight: 85 }])
    expect(lastTest(S)).toBe('2026-11-01')
    expect(makeRoutine('q', 'Q', []).folder).toBe('Archive')
  })
})
