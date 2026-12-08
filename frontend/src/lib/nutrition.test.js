import { describe, expect, it } from 'vitest'
import {
  readEntry, entryTotals, sumTotals, entriesOn, mealsOn, dayTotals, withStamped, entryFromFood, quickEntry,
  recentFoods, copyMeal, matchesQuery, goalsOf, macrosFromSplit, supplementsOf, suppTaken, withSuppTaken,
  suppProgress, waterOn, withWater, shiftDay, foodsOf, macroKcal, averageTotals, readFood,
} from './nutrition.js'
import { foodFromProduct } from './open-food-facts.js'
import { BASE_FOODS, baseFoods } from './food-db.js'
import { STAMPED_MAPS, mergeStates } from './sync-merge.js'
import * as Server from '../../../api/sync-stamps.js'

const oats = { name: 'Aveia', unit: 'g', per: { kcal: 379, p: 13.2, c: 67.7, f: 6.5 } }

describe('diary entries', () => {
  it('scales the per-100 values by the amount', () => {
    const e = entryFromFood(oats, { d: '2026-12-07', meal: 'breakfast', amount: 50, at: 1 })
    expect(entryTotals(e)).toEqual({ kcal: 189.5, p: 6.6, c: 33.9, f: 3.3 })
  })

  it('takes a quick add as the totals themselves', () => {
    const e = quickEntry({ d: '2026-12-07', meal: 'lunch', name: '', kcal: 650, p: 40, c: 70, f: 20 })
    expect(readEntry(e).name).toBe('Quick add')
    expect(entryTotals(readEntry(e))).toEqual({ kcal: 650, p: 40, c: 70, f: 20 })
  })

  it('drops broken and cleared entries', () => {
    expect(readEntry({ _ts: 5 })).toBe(null)
    expect(readEntry({ d: 'today', name: 'x', amount: 10 })).toBe(null)
    expect(readEntry({ d: '2026-12-07', name: 'x', amount: 0 })).toBe(null)
    expect(readEntry({ d: '2026-12-07', name: 'x', amount: 10, meal: 'brunch' }).meal).toBe('snacks')
  })

  it('sums a day by meal and in total, a removal included', () => {
    let log = {}
    log = withStamped(log, 'a', entryFromFood(oats, { d: '2026-12-07', meal: 'breakfast', amount: 100, at: 1 }), 1)
    log = withStamped(log, 'b', quickEntry({ d: '2026-12-07', meal: 'dinner', kcal: 500, p: 30, c: 50, f: 10, at: 2 }), 2)
    log = withStamped(log, 'c', entryFromFood(oats, { d: '2026-12-06', meal: 'lunch', amount: 100, at: 3 }), 3)
    log = withStamped(log, 'd', entryFromFood(oats, { d: '2026-12-07', meal: 'lunch', amount: 100, at: 4 }), 4)
    log = withStamped(log, 'd', null, 5)
    const S = { foodLog: log }
    expect(entriesOn(S, '2026-12-07').map(e => e.id)).toEqual(['a', 'b'])
    expect(mealsOn(S, '2026-12-07').lunch).toEqual([])
    expect(dayTotals(S, '2026-12-07')).toEqual({ kcal: 879, p: 43.2, c: 117.7, f: 16.5 })
    expect(log.d).toEqual({ _ts: 5 })
  })

  it('rounds totals: whole calories, grams to one decimal', () => {
    expect(sumTotals([{ kcal: 10.4, p: 1.04 }, { kcal: 10.4, p: 1.04 }])).toEqual({ kcal: 21, p: 2.1, c: 0, f: 0 })
    expect(macroKcal({ p: 10, c: 10, f: 10 })).toBe(170)
  })

  it('lists recent foods once each, newest first, with the last amount', () => {
    const S = { foodLog: {
      a: { ...entryFromFood(oats, { d: '2026-12-05', meal: 'breakfast', amount: 40, at: 1 }), _ts: 1 },
      b: { ...entryFromFood({ ...oats, name: 'Banana' }, { d: '2026-12-06', meal: 'snacks', amount: 120, at: 2 }), _ts: 2 },
      c: { ...entryFromFood(oats, { d: '2026-12-07', meal: 'breakfast', amount: 60, at: 3 }), _ts: 3 },
      q: { ...quickEntry({ d: '2026-12-07', meal: 'lunch', kcal: 1 }), _ts: 4 },
    } }
    expect(recentFoods(S).map(f => [f.name, f.lastAmount])).toEqual([['Aveia', 60], ['Banana', 120]])
  })

  it('copies a meal to another day', () => {
    const S = { foodLog: { a: { ...entryFromFood(oats, { d: '2026-12-06', meal: 'breakfast', amount: 40, at: 1 }), _ts: 1 } } }
    let n = 0
    const pairs = copyMeal(S, '2026-12-06', '2026-12-07', 'breakfast', () => 'n' + n++, 100)
    expect(pairs).toHaveLength(1)
    expect(pairs[0][0]).toBe('n0')
    expect(pairs[0][1]).toMatchObject({ d: '2026-12-07', meal: 'breakfast', amount: 40, at: 100 })
    expect(pairs[0][1].id).toBeUndefined()
  })

  it('averages the days that have entries', () => {
    const S = { foodLog: {
      a: { ...quickEntry({ d: '2026-12-01', meal: 'lunch', kcal: 2000, p: 100 }), _ts: 1 },
      b: { ...quickEntry({ d: '2026-12-03', meal: 'lunch', kcal: 1000, p: 50 }), _ts: 1 },
    } }
    expect(averageTotals(S, '2026-12-01', '2026-12-07')).toEqual({ days: 2, kcal: 1500, p: 75, c: 0, f: 0 })
  })
})

describe('foods and search', () => {
  it('finds a food without accents, in either name', () => {
    expect(matchesQuery({ name: 'Pão integral' }, 'pao')).toBe(true)
    expect(matchesQuery({ name: 'Pão integral', alt: 'Wholemeal bread' }, 'bread whole')).toBe(true)
    expect(matchesQuery({ name: 'Arroz' }, 'massa')).toBe(false)
  })

  it('reads own foods by name and skips removed ones', () => {
    const S = { foods: { x: { name: 'Zeta', per: { kcal: 1 }, _ts: 1 }, y: { name: 'Alfa', per: {}, _ts: 1 }, z: { _ts: 2 } } }
    expect(foodsOf(S).map(f => f.name)).toEqual(['Alfa', 'Zeta'])
  })

  it('keeps the built-in foods sane', () => {
    const ids = new Set()
    for (const b of BASE_FOODS) {
      expect(ids.has(b.id), b.id).toBe(false)
      ids.add(b.id)
      // The macros never stand for many more calories than the food has (alcohol and fibre aside).
      expect(macroKcal(b), b.id).toBeLessThanOrEqual(b.kcal * 1.15 + 5)
      expect(readFood({ name: b.en, per: b })).not.toBe(null)
    }
    expect(baseFoods('pt')[0].name).toBe('Arroz branco cozido')
    expect(baseFoods('en')[0].alt).toBe('Arroz branco cozido')
  })

  it('turns an Open Food Facts product into a food', () => {
    const food = foodFromProduct({
      code: '5601234567890', product_name: 'Iogurte', brands: 'Marca, Outra', quantity: '4 x 125 g',
      serving_quantity: 125, serving_size: '1 pot (125 g)',
      nutriments: { 'energy-kcal_100g': 61, proteins_100g: 3.5, carbohydrates_100g: 4.7, fat_100g: 3.3, sugars_100g: 4.7 },
    }, 'pt')
    expect(food).toEqual({
      name: 'Iogurte', brand: 'Marca', unit: 'g', per: { kcal: 61, p: 3.5, c: 4.7, f: 3.3, sug: 4.7 },
      serving: 125, servingName: '1 pot (125 g)', code: '5601234567890', src: 'off',
    })
    expect(foodFromProduct({ product_name: 'x', quantity: '1 l', nutriments: { energy_100g: 418.4 } }).per.kcal).toBe(100)
    expect(foodFromProduct({ product_name: 'x', quantity: '1 l', nutriments: { energy_100g: 418.4 } }).unit).toBe('ml')
    expect(foodFromProduct({ product_name: 'x', nutriments: {} })).toBe(null)
  })
})

describe('goals', () => {
  it('fills the goals not set with the defaults', () => {
    expect(goalsOf({ nutritionGoals: { kcal: 2500, p: 0 } })).toEqual({ kcal: 2500, p: 140, c: 220, f: 70, water: 2500 })
  })
  it('works out grams from a calorie split', () => {
    expect(macrosFromSplit(2000, { p: 30, c: 40, f: 30 })).toEqual({ p: 150, c: 200, f: 67 })
  })
})

describe('supplements and water', () => {
  const S = { supplements: {
    c: { name: 'Creatina', dose: '5 g', when: 'post', _ts: 1 },
    v: { name: 'Vitamina D', when: 'morning', _ts: 1 },
    gone: { _ts: 2 },
  } }

  it('sorts supplements by time of day', () => {
    expect(supplementsOf(S).map(s => s.name)).toEqual(['Vitamina D', 'Creatina'])
  })

  it('ticks a supplement on one day only, and unticks it', () => {
    let log = withSuppTaken({}, '2026-12-07', 'c', true, 10)
    const T = { ...S, suppLog: log }
    expect(suppTaken(T, '2026-12-07', 'c')).toBe(true)
    expect(suppTaken(T, '2026-12-06', 'c')).toBe(false)
    expect(suppProgress(T, '2026-12-07')).toEqual({ taken: 1, total: 2 })
    log = withSuppTaken(log, '2026-12-07', 'c', false, 11)
    expect(suppTaken({ ...S, suppLog: log }, '2026-12-07', 'c')).toBe(false)
    expect(log['2026-12-07:c']).toEqual({ _ts: 11 })
  })

  it('counts water per day, never below zero', () => {
    let w = withWater({}, '2026-12-07', 500, 1)
    expect(waterOn({ water: w }, '2026-12-07')).toBe(500)
    w = withWater(w, '2026-12-07', -100, 2)
    expect(waterOn({ water: w }, '2026-12-07')).toBe(0)
  })

  it('moves a day across a month end', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28')
  })
})

describe('sync', () => {
  const keys = ['foodLog', 'foods', 'supplements', 'suppLog', 'water']

  it('merges every nutrition map entry by entry, on the server too', () => {
    for (const k of keys) expect(STAMPED_MAPS).toContain(k)
    expect(Server.STAMPED_MAPS).toEqual(STAMPED_MAPS)
  })

  it('keeps what two devices logged, and a removal made on one', () => {
    const phone = { _ts: 20, workouts: [], foodLog: { a: { d: '2026-12-07', name: 'A', amount: 1, _ts: 10 }, b: { _ts: 20 } } }
    const laptop = { _ts: 15, workouts: [], foodLog: { b: { d: '2026-12-07', name: 'B', amount: 1, _ts: 5 }, c: { d: '2026-12-07', name: 'C', amount: 1, _ts: 15 } } }
    const merged = mergeStates(phone, laptop)
    expect(Object.keys(merged.foodLog).sort()).toEqual(['a', 'b', 'c'])
    expect(merged.foodLog.b).toEqual({ _ts: 20 })
  })
})

describe('six meals', () => {
  it('runs through the day and keeps old snacks as the afternoon snack', async () => {
    const n = await import('./nutrition.js')
    expect(n.MEALS).toEqual(['breakfast', 'morningSnack', 'lunch', 'snacks', 'dinner', 'eveningSnack'])
    expect(n.MEAL_LABEL.snacks).toBe('Afternoon snack')
    expect(n.readEntry({ d: '2026-12-08', meal: 'eveningSnack', name: 'Iogurte', amount: 100, unit: 'g', per: { kcal: 60 } }).meal).toBe('eveningSnack')
    expect(n.readEntry({ d: '2026-12-08', meal: 'brunch', name: 'x', amount: 1, unit: 'g', per: { kcal: 1 } }).meal).toBe('snacks')
    expect(Object.keys(n.mealsOn({ food: {} }, '2026-12-08'))).toEqual(n.MEALS)
    expect(n.WATER_GOAL_CHOICES.every(x => x >= n.WATER_GOAL_MIN && x <= n.WATER_GOAL_MAX)).toBe(true)
  })
})
