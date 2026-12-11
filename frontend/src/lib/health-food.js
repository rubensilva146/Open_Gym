// Weighty: the day's food and water out to Health Connect, so Samsung Health and other apps see
// them. One nutrition record and one hydration record per day, each with our own id
// ("weighty-food-<date>", "weighty-water-<date>"): writing a day again replaces it, and a day
// emptied in the app is taken out. Only the last FOOD_DAYS days are kept in step.
//
// Pure: what to write is worked out here; lib/health-sync.js sends it (HC.writeFood).
import { dayTotals, waterOn } from './nutrition.js'

export const FOOD_DAYS = 7

const round1 = v => Math.round((Number(v) || 0) * 10) / 10

/** The ISO dates of the last `n` days up to `today`, oldest first. */
export function lastDays(today, n = FOOD_DAYS) {
  const [y, m, d] = String(today).split('-').map(Number)
  const out = []
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1, d - i))
    out.push(dt.toISOString().slice(0, 10))
  }
  return out
}

/** One day as Health Connect takes it: { d, kcal, protein, carbs, fat, water } (water in ml). */
export function foodDay(S, d) {
  const t = dayTotals(S, d)
  return {
    d,
    kcal: Math.round(Number(t.kcal) || 0),
    protein: round1(t.p),
    carbs: round1(t.c),
    fat: round1(t.f),
    water: Math.round(waterOn(S, d) || 0),
  }
}

const foodKey = x => [x.kcal, x.protein, x.carbs, x.fat].join('|')
const empty = x => !x.kcal && !x.protein && !x.carbs && !x.fat

/**
 * What changed since the last write. `written` is { '<date>': { food, water } } from the last
 * time (the fingerprints). Returns { write: [days], remove: { food: [dates], water: [dates] },
 * written } where `written` is the new map to keep for those days.
 */
export function planFood(S, written = {}, today) {
  const write = []
  const remove = { food: [], water: [] }
  const next = {}
  for (const d of lastDays(today)) {
    const day = foodDay(S, d)
    const before = written?.[d] || {}
    const food = empty(day) ? '' : foodKey(day)
    const water = day.water > 0 ? String(day.water) : ''
    const out = { ...day }
    let send = false
    if (food !== (before.food || '')) {
      if (food) send = true
      else if (before.food) remove.food.push(d)
    }
    if (!food) { out.kcal = 0; out.protein = 0; out.carbs = 0; out.fat = 0 }
    if (water !== (before.water || '')) {
      if (water) send = true
      else if (before.water) remove.water.push(d)
    }
    if (send) write.push({ ...out, food: !!food, hasWater: !!water })
    if (food || water) next[d] = { food, water }
  }
  return { write, remove, written: next }
}
