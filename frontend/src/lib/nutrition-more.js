// Nutrition, phase 2 of docs/WEIGHTY_ROADMAP.md: goals from a cut, bulk or maintenance, supplement
// stock, recipes, and a week of planned meals with its shopping list.
//
//   S.nutritionMode = { mode: 'cut' | 'maintain' | 'bulk', maint: kcal }   a plain setting
//   S.supplements[id].stock / .stockFrom   doses in the pack and the day it was counted (lib/nutrition.js)
//   S.foods[id].recipe = { items: [{ name, unit, amount, per }], servings }   a food made of others
//   S.mealPlan = { '<date>:<meal>': { fav: '<favourite id>', _ts } }   a stamped map, one per slot
//
// Pure: no React, no store.

import { readPer, readRecipe, entryTotals, sumTotals, suppKey, MEALS, shiftDay } from './nutrition.js'
import { plannedOn } from './nutrition-reminders.js'
import { favsOf } from './nutrition-plus.js'

const isMap = x => !!x && typeof x === 'object' && !Array.isArray(x)
const num = x => { const n = Number(x); return Number.isFinite(n) && n > 0 ? n : 0 }
const round1 = v => Math.round(v * 10) / 10

// ---------- cut, bulk, maintenance ----------

export const MODES = ['cut', 'maintain', 'bulk']
export const MODE_LABEL = { cut: 'Cut', maintain: 'Maintain', bulk: 'Bulk' }
/** Calories against maintenance, protein and fat per kg of body weight. */
export const MODE_RULES = {
  cut: { kcal: 0.85, p: 2.2, f: 0.8 },
  maintain: { kcal: 1, p: 1.8, f: 0.9 },
  bulk: { kcal: 1.1, p: 1.8, f: 1 },
}
/** A first guess at maintenance for someone who trains: about 33 kcal per kg. */
export const MAINT_PER_KG = 33

/** The latest body weight in kg, or 0 with none logged. */
export function weightKg(S) {
  const list = (Array.isArray(S?.bodyweight) ? S.bodyweight : []).filter(b => b && num(b.w) && b.d)
  if (!list.length) return 0
  const last = list.reduce((a, b) => (b.d > a.d || (b.d === a.d && num(b.t) > num(a.t)) ? b : a))
  return round1(S.unit === 'lb' ? num(last.w) / 2.20462 : num(last.w))
}

/** The stored mode, or null. */
export function modeOf(S) {
  const m = isMap(S?.nutritionMode) ? S.nutritionMode : {}
  if (!MODES.includes(m.mode)) return null
  return { mode: m.mode, maint: Math.round(num(m.maint)) || 0 }
}

/**
 * Daily goals for a mode: calories from maintenance, protein and fat from body weight, the rest
 * in carbs. Water stays as given (`water`). Returns { kcal, p, c, f, water }.
 */
export function goalsForMode({ mode, kg, maint, water = 2500 }) {
  const rule = MODE_RULES[mode] || MODE_RULES.maintain
  const w = num(kg)
  const m = num(maint) || Math.round(w * MAINT_PER_KG)
  const kcal = Math.round(m * rule.kcal / 10) * 10
  const p = Math.round(w * rule.p)
  const f = Math.round(w * rule.f)
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4))
  return { kcal, p, c, f, water: Math.round(num(water)) || 2500 }
}

// ---------- supplement stock ----------

/** Doses taken of supplement `id` from `from` on (that day included). */
export function dosesSince(S, id, from) {
  const log = isMap(S?.suppLog) ? S.suppLog : {}
  let n = 0
  for (const e of Object.values(log)) if (isMap(e) && e.s === id && typeof e.d === 'string' && e.d >= from && log[suppKey(e.d, id)] === e) n++
  return n
}

/**
 * How a supplement's pack stands on `today`: { left, days, low } or null when it has no stock.
 * `days` is how many more planned days it lasts; `low` once that is a week or less.
 */
export function suppStock(S, supp, today) {
  if (!supp || !(supp.stock > 0) || !supp.stockFrom) return null
  const left = Math.max(0, supp.stock - dosesSince(S, supp.id, supp.stockFrom))
  let days = 0
  // Count the planned days ahead (its weekdays) until the doses run out, a year at most.
  for (let i = 0, rest = left; rest > 0 && i < 366; i++) if (plannedOn(supp, shiftDay(today, i))) { rest--; days = i + 1 }
  return { left, days, low: left <= 7 || days <= 7 }
}

// ---------- recipes ----------

/**
 * A food made of ingredients: its values per 100 g of the whole dish, one serving a share of the
 * total weight. Returns a food (readFood shape with `recipe`) or null without a name or ingredients.
 */
export function recipeFood({ name, servings, items }) {
  const recipe = readRecipe({ items, servings })
  const clean = String(name || '').trim().slice(0, 80)
  if (!recipe || !clean) return null
  const weight = recipe.items.reduce((a, x) => a + x.amount, 0)
  const total = sumTotals(recipe.items.map(x => entryTotals({ per: x.per, amount: x.amount })))
  const per = {}
  for (const [k, v] of Object.entries(total)) per[k] = round1(v * 100 / weight)
  return {
    name: clean, unit: 'g', per: readPer(per), src: 'own',
    serving: round1(weight / recipe.servings), servingName: '1 serving', recipe,
  }
}

/** What the whole recipe adds up to: { kcal, p, c, f, weight }. */
export function recipeTotals(items) {
  const list = (items || []).filter(x => num(x.amount))
  return { ...sumTotals(list.map(x => entryTotals({ per: x.per, amount: x.amount }))), weight: round1(list.reduce((a, x) => a + num(x.amount), 0)) }
}

// ---------- the week's meal plan ----------

export const PLAN_DAYS = 7
export const planKey = (d, meal) => d + ':' + meal

/** The favourite planned for one meal of one day, or null. */
export function plannedFav(S, d, meal, favs = favsOf(S)) {
  const e = isMap(S?.mealPlan) ? S.mealPlan[planKey(d, meal)] : null
  if (!isMap(e) || typeof e.fav !== 'string') return null
  return favs.find(f => f.id === e.fav) || null
}

/** The plan of the `PLAN_DAYS` days from `from`: [{ d, meals: { breakfast: fav or null, … } }]. */
export function weekPlan(S, from, days = PLAN_DAYS) {
  const favs = favsOf(S)
  return Array.from({ length: days }, (_, i) => {
    const d = shiftDay(from, i)
    return { d, meals: Object.fromEntries(MEALS.map(m => [m, plannedFav(S, d, m, favs)])) }
  })
}

/**
 * The shopping list for a plan: every ingredient of every planned favourite, added up by name and
 * unit, by name. [{ key, name, unit, amount, times }]
 */
export function shoppingList(plan) {
  const by = new Map()
  for (const day of plan || []) for (const fav of Object.values(day.meals || {})) {
    if (!fav) continue
    for (const it of fav.items || []) {
      if (it.quick) continue
      const key = (it.name + '|' + it.unit).toLowerCase()
      const row = by.get(key) || { key, name: it.name, unit: it.unit, amount: 0, times: 0 }
      row.amount = round1(row.amount + num(it.amount))
      row.times++
      by.set(key, row)
    }
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** How many meals are planned in a plan. */
export const plannedCount = plan => (plan || []).reduce((n, day) => n + Object.values(day.meals || {}).filter(Boolean).length, 0)
