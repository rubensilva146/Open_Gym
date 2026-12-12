import { describe, expect, it } from 'vitest'
import { goalsForMode, weightKg, modeOf, suppStock, dosesSince, recipeFood, recipeTotals, weekPlan, shoppingList, plannedCount } from './nutrition-more.js'
import { readFood, readSupp, supplementsOf } from './nutrition.js'

describe('cut, bulk and maintenance', () => {
  it('builds goals from body weight', () => {
    expect(goalsForMode({ mode: 'cut', kg: 80, maint: 2800 })).toEqual({ kcal: 2380, p: 176, c: 275, f: 64, water: 2500 })
    expect(goalsForMode({ mode: 'bulk', kg: 80 })).toMatchObject({ kcal: 2900, p: 144, f: 80 })
    expect(goalsForMode({ mode: 'maintain', kg: 80, maint: 2640 }).kcal).toBe(2640)
  })
  it('reads the latest weight in kg and the stored mode', () => {
    expect(weightKg({ unit: 'lb', bodyweight: [{ d: '2026-01-01', w: 200 }, { d: '2026-02-01', w: 176.4 }] })).toBe(80)
    expect(weightKg({})).toBe(0)
    expect(modeOf({ nutritionMode: { mode: 'cut', maint: 2500 } })).toEqual({ mode: 'cut', maint: 2500, kg: 0, auto: false, lean: false, leanKg: 0 })
    expect(modeOf({ nutritionMode: { mode: 'x' } })).toBe(null)
  })
})

describe('supplement stock', () => {
  const S = {
    supplements: { c: { name: 'Creatine', stock: 10, stockFrom: '2026-12-01', _ts: 1 }, v: { name: 'D', _ts: 1 } },
    suppLog: {
      '2026-11-30:c': { d: '2026-11-30', s: 'c', _ts: 1 },
      '2026-12-01:c': { d: '2026-12-01', s: 'c', _ts: 1 },
      '2026-12-02:c': { d: '2026-12-02', s: 'c', _ts: 1 },
      '2026-12-03:c': { _ts: 2 },
    },
  }
  it('counts down from the day it was counted', () => {
    expect(readSupp({ name: 'x', stock: 30, stockFrom: '2026-12-01' })).toMatchObject({ stock: 30, stockFrom: '2026-12-01' })
    expect(readSupp({ name: 'x', stock: 30 }).stock).toBeUndefined()
    expect(dosesSince(S, 'c', '2026-12-01')).toBe(2)
    const [c, v] = supplementsOf(S)
    expect(suppStock(S, c, '2026-12-03')).toEqual({ left: 8, days: 8, low: false })
    expect(suppStock(S, v, '2026-12-03')).toBe(null)
  })
  it('is low with a week or less left', () => {
    const s = { ...S, supplements: { c: { name: 'C', stock: 4, stockFrom: '2026-12-01', days: [1], _ts: 1 } } }
    expect(suppStock(s, supplementsOf(s)[0], '2026-12-03')).toMatchObject({ left: 2, low: true })
  })
})

describe('recipes', () => {
  const items = [
    { name: 'Oats', unit: 'g', amount: 100, per: { kcal: 380, p: 13, c: 60, f: 7 } },
    { name: 'Milk', unit: 'ml', amount: 300, per: { kcal: 50, p: 3.4, c: 4.8, f: 1.8 } },
  ]
  it('turns ingredients into a food per 100 g', () => {
    const f = recipeFood({ name: 'Porridge', servings: 2, items })
    expect(f.per).toEqual({ kcal: 132.5, p: 5.8, c: 18.6, f: 3.1 })
    expect(f.serving).toBe(200)
    expect(readFood(f).recipe.items).toHaveLength(2)
    expect(recipeTotals(items)).toMatchObject({ kcal: 530, weight: 400 })
    expect(recipeFood({ name: '', items })).toBe(null)
    expect(recipeFood({ name: 'x', items: [] })).toBe(null)
  })
})

describe('meal plan and shopping list', () => {
  const S = {
    mealFavs: {
      f1: { name: 'Oats bowl', items: [{ name: 'Oats', unit: 'g', amount: 80, per: { kcal: 380 } }, { name: 'Milk', unit: 'ml', amount: 250, per: { kcal: 50 } }], _ts: 1 },
      f2: { name: 'Shake', items: [{ name: 'Milk', unit: 'ml', amount: 300, per: { kcal: 50 } }], _ts: 1 },
    },
    mealPlan: {
      '2026-12-08:breakfast': { fav: 'f1', _ts: 1 },
      '2026-12-09:breakfast': { fav: 'f1', _ts: 1 },
      '2026-12-09:snacks': { fav: 'f2', _ts: 1 },
      '2026-12-10:lunch': { _ts: 2 },
      '2026-12-11:lunch': { fav: 'gone', _ts: 2 },
    },
  }
  it('lays out the week and adds up what to buy', () => {
    const plan = weekPlan(S, '2026-12-08')
    expect(plan).toHaveLength(7)
    expect(plan[0].meals.breakfast.name).toBe('Oats bowl')
    expect(plan[3].meals.lunch).toBe(null)
    expect(plannedCount(plan)).toBe(3)
    expect(shoppingList(plan)).toEqual([
      { key: 'milk|ml', name: 'Milk', unit: 'ml', amount: 800, times: 3 },
      { key: 'oats|g', name: 'Oats', unit: 'g', amount: 160, times: 2 },
    ])
  })
})
