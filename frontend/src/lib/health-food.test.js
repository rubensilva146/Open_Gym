import { describe, it, expect } from 'vitest'
import { lastDays, foodDay, planFood, FOOD_DAYS } from './health-food.js'

const S = {
  foodLog: {
    a: { d: '2026-12-10', meal: 'lunch', quick: true, name: 'X', per: { kcal: 600, p: 40, c: 60, f: 20 }, _ts: 1 },
    b: { d: '2026-12-11', meal: 'dinner', quick: true, name: 'Y', per: { kcal: 400, p: 30, c: 20, f: 10 }, _ts: 1 },
  },
  water: { '2026-12-11': { ml: 1500, _ts: 1 } },
}

describe('health-food', () => {
  it('lists the last days, oldest first, across a month', () => {
    expect(lastDays('2026-03-02', 3)).toEqual(['2026-02-28', '2026-03-01', '2026-03-02'])
    expect(lastDays('2026-12-11')).toHaveLength(FOOD_DAYS)
  })
  it('sums a day', () => {
    const d = foodDay(S, '2026-12-11')
    expect(d).toMatchObject({ kcal: 400, protein: 30, carbs: 20, fat: 10, water: 1500 })
  })
  it('writes the changed days, then nothing', () => {
    const a = planFood(S, {}, '2026-12-11')
    expect(a.write.map(x => x.d)).toEqual(['2026-12-10', '2026-12-11'])
    expect(a.write[0]).toMatchObject({ food: true, hasWater: false })
    expect(a.write[1]).toMatchObject({ food: true, hasWater: true, water: 1500 })
    const b = planFood(S, a.written, '2026-12-11')
    expect(b.write).toEqual([])
    expect(b.remove).toEqual({ food: [], water: [] })
  })
  it('removes a day emptied in the app', () => {
    const a = planFood(S, {}, '2026-12-11')
    const S2 = { ...S, foodLog: { b: S.foodLog.b }, water: {} }
    const b = planFood(S2, a.written, '2026-12-11')
    expect(b.remove).toEqual({ food: ['2026-12-10'], water: ['2026-12-11'] })
    expect(b.write).toEqual([])
    expect(Object.keys(b.written)).toEqual(['2026-12-11'])
  })
})
