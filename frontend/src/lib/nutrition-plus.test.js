import { describe, expect, it } from 'vitest'
import { favsOf, favFromMeal, favEntries, readFav, goalsOn, dayAdjustOf, trainingDay } from './nutrition-plus.js'
import { STAMPED_MAPS } from './sync-merge.js'
import { STAMPED_MAPS as API_STAMPED } from '../../../api/sync-stamps.js'

const oats = { d: '2026-12-07', meal: 'breakfast', name: 'Oats', unit: 'g', amount: 80, per: { kcal: 370, p: 13, c: 60, f: 7 }, at: 1 }
const milk = { d: '2026-12-07', meal: 'breakfast', name: 'Milk', unit: 'ml', amount: 250, per: { kcal: 64, p: 3.4, c: 4.8, f: 3.6 }, at: 2 }
const lunch = { d: '2026-12-07', meal: 'lunch', name: 'Rice', unit: 'g', amount: 150, per: { kcal: 130, p: 2.7, c: 28, f: 0.3 }, at: 3 }
const S0 = () => ({ foodLog: { a: oats, b: milk, c: lunch }, workouts: [], routines: [], week: {} })

describe('favourite meals', () => {
  it('saves one meal of a day, without its day, meal or time', () => {
    const fav = favFromMeal(S0(), '2026-12-07', 'breakfast', '  My breakfast ')
    expect(fav.name).toBe('My breakfast')
    expect(fav.items.map(i => i.name)).toEqual(['Oats', 'Milk'])
    expect(fav.items[0]).not.toHaveProperty('d')
    expect(fav.items[0]).not.toHaveProperty('meal')
    expect(fav.items[0]).not.toHaveProperty('at')
    expect(favFromMeal(S0(), '2026-12-07', 'dinner', 'x')).toBe(null)
    expect(favFromMeal(S0(), '2026-12-07', 'breakfast', '  ')).toBe(null)
  })

  it('logs it again into any meal of any day, with new ids', () => {
    const fav = favFromMeal(S0(), '2026-12-07', 'breakfast', 'B')
    let n = 0
    const pairs = favEntries(fav, { d: '2026-12-09', meal: 'snacks', newId: () => 'n' + (++n), now: 100 })
    expect(pairs.map(p => p[0])).toEqual(['n1', 'n2'])
    expect(pairs[1][1]).toMatchObject({ d: '2026-12-09', meal: 'snacks', name: 'Milk', amount: 250, at: 101 })
  })

  it('lists them by name with their totals, and leaves removed or broken ones out', () => {
    const fav = favFromMeal(S0(), '2026-12-07', 'breakfast', 'Zeta')
    const S = { mealFavs: { x: { ...fav, _ts: 1 }, y: { name: 'Alpha', items: [lunch], _ts: 1 }, gone: { _ts: 2 }, bad: { name: 'No items', items: [] } } }
    const list = favsOf(S)
    expect(list.map(f => f.name)).toEqual(['Alpha', 'Zeta'])
    expect(list[1].totals.kcal).toBe(Math.round(370 * 0.8 + 64 * 2.5))
    expect(readFav({ name: 'x', items: [{ name: 'broken' }] })).toBe(null)
  })

  it('syncs entry by entry, on the phone and on the server', () => {
    expect(STAMPED_MAPS).toContain('mealFavs')
    expect(API_STAMPED).toContain('mealFavs')
  })
})

describe('training-day calories', () => {
  const goals = { kcal: 2000, p: 140, c: 220, f: 70, water: 2500 }
  it('leaves the goals as they are with no adjustment set', () => {
    expect(goalsOn({ nutritionGoals: goals }, '2026-12-07')).toMatchObject({ kcal: 2000, c: 220, day: null, delta: 0 })
  })

  it('adds the training amount on a day with a workout, all of it as carbs', () => {
    const S = { nutritionGoals: goals, nutritionDayAdjust: { train: 300, rest: 200 }, workouts: [{ id: 'w', d: '2026-12-07' }] }
    expect(trainingDay(S, '2026-12-07')).toBe(true)
    expect(goalsOn(S, '2026-12-07')).toMatchObject({ kcal: 2300, c: 295, p: 140, f: 70, day: 'train', delta: 300 })
  })

  it('takes the rest amount off on a day with nothing done or planned, never below zero', () => {
    const S = { nutritionGoals: goals, nutritionDayAdjust: { train: 300, rest: 200 }, workouts: [] }
    expect(goalsOn(S, '2026-12-08')).toMatchObject({ kcal: 1800, c: 170, day: 'rest', delta: -200 })
    const tiny = { nutritionGoals: { ...goals, kcal: 100, c: 10 }, nutritionDayAdjust: { rest: 500 } }
    expect(goalsOn(tiny, '2026-12-08')).toMatchObject({ kcal: 0, c: 0, delta: -100 })
  })

  it('a planned day counts as training too', () => {
    const S = { routines: [], week: {}, dayPlan: {}, nutritionGoals: goals, nutritionDayAdjust: { train: 250 }, workouts: [],
      trainingPlan: { p1: { kind: 'run', days: [1], title: 'Run', _ts: 1 } } }
    expect(goalsOn(S, '2026-12-07').day).toBe('train')   // a Monday
    expect(goalsOn(S, '2026-12-08')).toMatchObject({ day: 'rest', delta: 0 })
  })

  it('reads the setting safely', () => {
    expect(dayAdjustOf({ nutritionDayAdjust: { train: -5, rest: 99999 } })).toEqual({ train: 0, rest: 2000, water: 0, cycle: false })
    expect(dayAdjustOf({})).toEqual({ train: 0, rest: 0, water: 0, cycle: false })
  })

  it('cycles carbs against fat, and adds water on a training day', () => {
    const base = { routines: [], week: {}, dayPlan: {}, nutritionGoals: { kcal: 2400, p: 160, c: 240, f: 80, water: 2500 },
      nutritionDayAdjust: { cycle: true, water: 500 }, trainingPlan: { p1: { kind: 'run', days: [1], title: 'Run', _ts: 1 } } }
    const train = goalsOn(base, '2026-12-07'), rest = goalsOn(base, '2026-12-08')
    expect(train).toMatchObject({ day: 'train', kcal: 2400, c: 300, f: 53, water: 3000 })
    expect(rest).toMatchObject({ day: 'rest', kcal: 2400, c: 180, f: 107, water: 2500 })
  })
})
