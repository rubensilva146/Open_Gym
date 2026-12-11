import { describe, it, expect } from 'vitest'
import { goalsOf, waterStepsOf, mealTabsOf, mealsShown, MEALS, WATER_STEPS } from './nutrition.js'
import { goalsOn } from './nutrition-plus.js'
import { mergeVitals } from './vitals.js'
import { STRETCH_ROUTINES, stretchRoutine } from './stretch-routines.js'
import { EXIDX } from './exercises.js'
import { sectionsToday, kindOfRoutine, pickerFilterFor } from './training-menu.js'
import { CATALOGUE } from './exercises.js'

const base = { routines: [], dayPlan: {}, week: {}, workouts: [], activities: {} }

describe('Weighty nutrition', () => {
  it('goals follow the weight when asked', () => {
    const S = { nutritionGoals: { kcal: 2400, p: 160, c: 250, f: 70, water: 3000 }, nutritionMode: { mode: 'cut', maint: 2800, kg: 80, auto: true },
      bodyweight: [{ d: '2026-12-01', w: 80 }, { d: '2026-12-10', w: 76 }] }
    const g = goalsOf(S)
    expect(g.p).toBe(Math.round(76 * 2.2))
    expect(g.kcal).toBe(Math.round(2660 * 0.85 / 10) * 10)
    expect(g.water).toBe(3000)
    // Under half a kilo, or not asked: the stored goals.
    expect(goalsOf({ ...S, bodyweight: [{ d: '2026-12-10', w: 79.7 }] }).kcal).toBe(2400)
    expect(goalsOf({ ...S, nutritionMode: { ...S.nutritionMode, auto: false } }).kcal).toBe(2400)
  })
  it('adds the watch’s active calories as carbs, unless turned off', () => {
    const S = { ...base, nutritionGoals: { kcal: 2000, c: 200 } }
    const g = goalsOn(S, '2026-12-10', { active: 400 })
    expect(g).toMatchObject({ kcal: 2400, c: 300, active: 400 })
    expect(goalsOn({ ...S, nutritionActive: false }, '2026-12-10', { active: 400 })).toMatchObject({ kcal: 2000, active: 0 })
  })
  it('water buttons and meal order', () => {
    expect(waterStepsOf({})).toEqual(WATER_STEPS)
    expect(waterStepsOf({ waterSteps: [330, 10, 750, 330, 1000, 1500] })).toEqual([330, 750, 1000])
    const S = { mealTabs: { order: ['dinner', 'lunch', 'x'], hidden: ['morningSnack'] } }
    expect(mealTabsOf(S).order).toEqual(['dinner', 'lunch', ...MEALS.filter(m => m !== 'dinner' && m !== 'lunch')])
    expect(mealsShown(S, {})).not.toContain('morningSnack')
    expect(mealsShown(S, { morningSnack: [{}] })).toContain('morningSnack')
  })
  it('stores active calories per day from the vitals read', () => {
    const v = mergeVitals({}, { kcal: [{ d: '2026-12-10', n: 451.6 }, { d: '2026-12-09', n: -3 }] }, { from: '2026-12-09', today: '2026-12-10' })
    expect(v.days['2026-12-10'].kcal).toBe(452)
    expect(v.days['2026-12-09']).toBeUndefined()
  })
})

describe('Weighty stretching and Home', () => {
  it('ready-made stretch routines use catalogue exercises, timed', () => {
    for (const r of STRETCH_ROUTINES) {
      const made = stretchRoutine(r.id, r.name)
      expect(made.ex.length).toBe(r.ex.length)
      for (const [id] of r.ex) expect(EXIDX[id], id).toBeTruthy()
    }
    expect(stretchRoutine('nope', 'x')).toBe(null)
  })
  it('yoga reads as stretching', () => {
    expect(kindOfRoutine({}, { id: 'a', name: 'Yoga' })).toBe('stretching')
  })
  it('sections today: done and kilometres', () => {
    const S = { ...base, routines: [{ id: 'r1', name: 'Push', ex: [] }],
      workouts: [{ d: '2026-12-10', routineId: 'r1' }],
      activities: { a: { d: '2026-12-10', sport: 'run', km: 5.24, min: 30, at: 1 } } }
    const x = sectionsToday(S, '2026-12-10')
    expect(x.strength.done).toBe(true)
    expect(x.cardio).toMatchObject({ done: true, km: 5.2 })
    expect(x.stretch.done).toBe(false)
  })
  it('the exercise picker keeps to the routine’s kind', () => {
    expect(pickerFilterFor('gym')).toBe(null)
    const stretch = CATALOGUE.filter(pickerFilterFor('stretching'))
    expect(stretch.length).toBeGreaterThan(100)
    expect(stretch.every(e => e.cat === 'stretching' || e.cat === 'mobility')).toBe(true)
    const run = CATALOGUE.filter(pickerFilterFor('run'))
    expect(run.length).toBeGreaterThan(5)
    expect(run.every(e => e.cat === 'cardio' && !/rope|bike/i.test(e.n))).toBe(true)
    for (const k of ['swim', 'ride', 'row', 'walk']) expect(CATALOGUE.filter(pickerFilterFor(k)).length, k).toBeGreaterThan(0)
  })
})
