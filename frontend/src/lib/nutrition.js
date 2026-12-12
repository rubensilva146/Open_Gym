// Nutrition: what you ate, the supplements you take and the water you drank, day by day.
//
// A food diary in the usual shape: four meals a day, each one a list of foods with an amount, and
// the day's calories and macros against your goals. Foods come from four places: the built-in
// list of everyday foods (lib/food-db.js), your own foods (S.foods), Open Food Facts by name or
// barcode (lib/open-food-facts.js), or a quick add of just the numbers.
//
// Stored the way activities and recovery sessions are (lib/activities.js): one entry per key, each
// with its own `_ts`, so the sync merges entry by entry (lib/sync-merge.js STAMPED_MAPS). A removal
// is a stamped empty entry (`{ _ts }`), never a deleted key, so it syncs and stays removed.
//
//   S.foodLog     = { '<id>': { d, meal, name, brand?, unit, amount, per: { kcal, p, c, f, fib?, sug?, salt? },
//                                quick?, foodId?, at, _ts } }
//                   `per` is per 100 g/ml (or the whole entry for a quick add), copied from the food
//                   when it was logged, so editing or deleting the food later never rewrites the past.
//   S.foods       = { '<id>': { name, brand?, unit, per: { … }, serving?, servingName?, code?, src, _ts } }
//   S.supplements = { '<id>': { name, dose?, when, order?, _ts } }
//   S.suppLog     = { '<date>:<supp id>': { d, s, at, _ts } }   a supplement ticked off on a day
//   S.water       = { '<date>': { ml, _ts } }
//   S.nutritionGoals = { kcal, p, c, f, water }               a plain setting
//
// Pure: no React, no store. The view (views/Nutrition.jsx) does the writing.

// Six meals in the order of the day. 'snacks' keeps its old key (it was the one snack before the
// morning and evening ones came) so entries logged then land in the afternoon snack.
import { leanKgOf } from './scale.js'
export const MEALS = ['breakfast', 'morningSnack', 'lunch', 'snacks', 'dinner', 'eveningSnack']
export const MEAL_LABEL = {
  breakfast: 'Breakfast', morningSnack: 'Morning snack', lunch: 'Lunch',
  snacks: 'Afternoon snack', dinner: 'Dinner', eveningSnack: 'Evening snack',
}
export const MEAL_ICON = { breakfast: 'sunrise', morningSnack: 'apple', lunch: 'sun', snacks: 'apple', dinner: 'moon', eveningSnack: 'apple' }

export const UNITS = ['g', 'ml']
export const NUTRIENTS = ['kcal', 'p', 'c', 'f', 'fib', 'sug', 'salt']

export const SUPP_TIMES = ['morning', 'pre', 'post', 'evening', 'any']
export const SUPP_TIME_LABEL = {
  morning: 'Morning', pre: 'Before training', post: 'After training', evening: 'Evening', any: 'Any time',
}

export const DEFAULT_GOALS = { kcal: 2000, p: 140, c: 220, f: 70, water: 2500 }
export const WATER_STEPS = [250, 500]
/** Your own water buttons (S.waterSteps, a plain setting): one to three amounts in ml. */
export const WATER_STEP_MIN = 50
export const WATER_STEP_MAX = 2000
export function waterStepsOf(S) {
  const list = (Array.isArray(S?.waterSteps) ? S.waterSteps : [])
    .map(v => Math.round(Number(v))).filter(v => v >= WATER_STEP_MIN && v <= WATER_STEP_MAX)
  return list.length ? [...new Set(list)].slice(0, 3) : WATER_STEPS
}

/**
 * The meals in your order, and which you hid (S.mealTabs = { order, hidden }, a plain setting):
 * every meal of MEALS once, the ones the order leaves out at the end in their usual place.
 */
export function mealTabsOf(S) {
  const m = S?.mealTabs && typeof S.mealTabs === 'object' ? S.mealTabs : {}
  const order = (Array.isArray(m.order) ? m.order : []).filter((k, i, a) => MEALS.includes(k) && a.indexOf(k) === i)
  return { order: [...order, ...MEALS.filter(k => !order.includes(k))], hidden: (Array.isArray(m.hidden) ? m.hidden : []).filter(k => MEALS.includes(k)) }
}

/** The meals to show: in your order, a hidden one still there on a day it has food. */
export function mealsShown(S, meals = {}) {
  const { order, hidden } = mealTabsOf(S)
  const shown = order.filter(k => !hidden.includes(k) || (meals[k] || []).length > 0)
  return shown.length ? shown : order
}
export const WATER_GOAL_MIN = 500
export const WATER_GOAL_MAX = 6000
export const WATER_GOAL_CHOICES = [1500, 2000, 2500, 3000, 3500, 4000]

const NAME_MAX = 80
const AMOUNT_MAX = 10000
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/
const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0 }
const round1 = v => Math.round(v * 10) / 10
const cleanText = (v, max = NAME_MAX) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Nutrient values cleaned: every one a number ≥ 0, the optional ones only when given. */
export function readPer(per) {
  const p = isMap(per) ? per : {}
  const out = { kcal: round1(num(p.kcal)), p: round1(num(p.p)), c: round1(num(p.c)), f: round1(num(p.f)) }
  for (const k of ['fib', 'sug', 'salt']) if (p[k] != null && p[k] !== '' && Number.isFinite(Number(p[k]))) out[k] = round1(num(p[k]))
  return out
}

/** Calories that the macros alone stand for (4 / 4 / 9 per gram). */
export const macroKcal = ({ p = 0, c = 0, f = 0 } = {}) => Math.round(p * 4 + c * 4 + f * 9)

/** One stored food read back, or null for a cleared or broken one. */
export function readFood(e) {
  if (!isMap(e)) return null
  const name = cleanText(e.name)
  if (!name) return null
  const serving = num(e.serving)
  return {
    name,
    ...(cleanText(e.brand) ? { brand: cleanText(e.brand) } : {}),
    unit: UNITS.includes(e.unit) ? e.unit : 'g',
    per: readPer(e.per),
    ...(serving > 0 && serving <= AMOUNT_MAX ? { serving: round1(serving) } : {}),
    ...(cleanText(e.servingName, 40) ? { servingName: cleanText(e.servingName, 40) } : {}),
    ...(cleanText(e.code, 32) ? { code: cleanText(e.code, 32) } : {}),
    src: ['own', 'off', 'base'].includes(e.src) ? e.src : 'own',
    // A recipe (lib/nutrition-more.js) keeps what it is made of, so it can be opened and changed.
    ...(readRecipe(e.recipe) ? { recipe: readRecipe(e.recipe) } : {}),
  }
}

/** The ingredients and servings of a recipe food, or null. Each ingredient is { name, unit, amount, per }. */
export function readRecipe(r) {
  if (!isMap(r) || !Array.isArray(r.items)) return null
  const items = r.items.filter(isMap).map(x => ({
    name: cleanText(x.name), unit: UNITS.includes(x.unit) ? x.unit : 'g',
    amount: Math.min(AMOUNT_MAX, round1(num(x.amount))), per: readPer(x.per),
  })).filter(x => x.name && x.amount > 0).slice(0, 40)
  if (!items.length) return null
  const servings = Math.min(50, Math.max(1, Math.round(num(r.servings)) || 1))
  return { items, servings }
}

/** Your own foods, by name. */
export function foodsOf(S) {
  const map = isMap(S?.foods) ? S.foods : {}
  const out = []
  for (const [id, e] of Object.entries(map)) {
    const f = readFood(e)
    if (f) out.push({ id, ...f })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** One diary entry read back, or null for a cleared or broken one. */
export function readEntry(e) {
  if (!isMap(e) || !ISO.test(String(e.d || ''))) return null
  const name = cleanText(e.name)
  if (!name) return null
  const quick = e.quick === true
  const amount = quick ? 0 : num(e.amount)
  if (!quick && !(amount > 0)) return null
  return {
    d: e.d,
    meal: MEALS.includes(e.meal) ? e.meal : 'snacks',
    name,
    ...(cleanText(e.brand) ? { brand: cleanText(e.brand) } : {}),
    unit: UNITS.includes(e.unit) ? e.unit : 'g',
    amount: Math.min(AMOUNT_MAX, round1(amount)),
    per: readPer(e.per),
    ...(quick ? { quick: true } : {}),
    ...(typeof e.foodId === 'string' && e.foodId ? { foodId: e.foodId } : {}),
    ...(num(e.serving) > 0 ? { serving: round1(num(e.serving)) } : {}),
    ...(cleanText(e.servingName, 40) ? { servingName: cleanText(e.servingName, 40) } : {}),
    at: num(e.at),
  }
}

/** What one entry adds to the day: { kcal, p, c, f, … }. */
export function entryTotals(entry) {
  if (!entry) return { kcal: 0, p: 0, c: 0, f: 0 }
  const per = readPer(entry.per)
  if (entry.quick) return per
  const k = num(entry.amount) / 100
  const out = {}
  for (const [key, v] of Object.entries(per)) out[key] = round1(v * k)
  return out
}

/** The sum of several totals. Calories round to whole numbers, grams to one decimal. */
export function sumTotals(list) {
  const out = { kcal: 0, p: 0, c: 0, f: 0 }
  for (const t of list) for (const [k, v] of Object.entries(t || {})) out[k] = (out[k] || 0) + num(v)
  for (const k of Object.keys(out)) out[k] = k === 'kcal' ? Math.round(out[k]) : round1(out[k])
  return out
}

/** Every entry of the diary, oldest first, as { id, …entry }. */
export function entriesOf(S) {
  const map = isMap(S?.foodLog) ? S.foodLog : {}
  const out = []
  for (const [id, e] of Object.entries(map)) {
    const x = readEntry(e)
    if (x) out.push({ id, ...x, _ts: num(e._ts) })
  }
  return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.at - b.at || a._ts - b._ts))
}

/** The entries of one day, in the order they were logged. */
export const entriesOn = (S, d) => entriesOf(S).filter(e => e.d === d)

/** { breakfast: [entries], lunch: [...], ... } for one day. */
export function mealsOn(S, d) {
  const out = Object.fromEntries(MEALS.map(m => [m, []]))
  for (const e of entriesOn(S, d)) out[e.meal].push(e)
  return out
}

/** The whole day's totals. */
export const dayTotals = (S, d) => sumTotals(entriesOn(S, d).map(entryTotals))

/** The days that have at least one entry, as a Set. */
export const loggedDays = S => new Set(entriesOf(S).map(e => e.d))

/**
 * A stamped map with `key` set to `value` (stamped `now`); a null value clears it with a stamped
 * empty entry, so the removal syncs.
 */
export function withStamped(map, key, value, now = Date.now()) {
  return { ...(isMap(map) ? map : {}), [key]: value ? { ...value, _ts: now } : { _ts: now } }
}

/** A diary entry for `food` (a readFood shape) of `amount` g/ml on `d` in `meal`. */
export function entryFromFood(food, { d, meal, amount, foodId, at = Date.now() }) {
  return {
    d, meal: MEALS.includes(meal) ? meal : 'snacks',
    name: food.name, ...(food.brand ? { brand: food.brand } : {}),
    unit: food.unit || 'g', amount: round1(num(amount)), per: readPer(food.per),
    ...(foodId ? { foodId } : {}),
    ...(food.serving ? { serving: food.serving } : {}),
    ...(food.servingName ? { servingName: food.servingName } : {}),
    at,
  }
}

/** A quick add: only the numbers, no food behind it. */
export function quickEntry({ d, meal, name, kcal, p, c, f, at = Date.now() }) {
  return { d, meal: MEALS.includes(meal) ? meal : 'snacks', name: cleanText(name) || 'Quick add', quick: true, amount: 0, unit: 'g', per: readPer({ kcal, p, c, f }), at }
}

/**
 * The foods you logged lately, newest first, each once (by name and brand), as foods ready to log
 * again, with the amount you had last time.
 */
export function recentFoods(S, limit = 20) {
  const seen = new Set()
  const out = []
  const all = entriesOf(S).filter(e => !e.quick)
  for (let i = all.length - 1; i >= 0 && out.length < limit; i--) {
    const e = all[i]
    const key = (e.name + '|' + (e.brand || '')).toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      key, name: e.name, ...(e.brand ? { brand: e.brand } : {}), unit: e.unit, per: e.per, lastAmount: e.amount,
      ...(e.serving ? { serving: e.serving } : {}), ...(e.servingName ? { servingName: e.servingName } : {}),
      ...(e.foodId ? { foodId: e.foodId } : {}),
    })
  }
  return out
}

/** Entries of one meal of `from` copied to `to` (new ids from `newId`), as [id, entry] pairs. */
export function copyMeal(S, from, to, meal, newId, now = Date.now()) {
  return entriesOn(S, from).filter(e => e.meal === meal).map((e, i) => {
    const { id, _ts, ...rest } = e // eslint-disable-line no-unused-vars
    return [newId(), { ...rest, d: to, at: now + i }]
  })
}

/** Lower-cased, without accents, so "pao" finds "Pão". */
export const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Whether every word of `q` is somewhere in the food's name or brand. */
export function matchesQuery(food, q) {
  const words = fold(q).split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = fold([food.name, food.brand, food.alt].filter(Boolean).join(' '))
  return words.every(w => hay.includes(w))
}

// ---------- cut, bulk, maintenance (lib/nutrition-more.js re-exports these) ----------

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
/** Weighty: protein per kg of lean mass, when a scale gives it (about the same as per body weight at 15 to 20% fat). */
export const LEAN_PROTEIN = { cut: 2.7, maintain: 2.2, bulk: 2.2 }
/** Maintenance from lean mass (Katch-McArdle, times 1.55 for someone who trains), to the nearest 10. */
export const leanMaint = lean => Math.round((370 + 21.6 * num(lean)) * 1.55 / 10) * 10

/** The latest body weight in kg, or 0 with none logged. */
export function weightKg(S) {
  const list = (Array.isArray(S?.bodyweight) ? S.bodyweight : []).filter(b => b && num(b.w) && b.d)
  if (!list.length) return 0
  const last = list.reduce((a, b) => (b.d > a.d || (b.d === a.d && num(b.t) > num(a.t)) ? b : a))
  return round1(S.unit === 'lb' ? num(last.w) / 2.20462 : num(last.w))
}

/** The stored mode, or null. `lean`: the goals follow the scale's lean mass (`leanKg` is the one they were made for). */
export function modeOf(S) {
  const m = isMap(S?.nutritionMode) ? S.nutritionMode : {}
  if (!MODES.includes(m.mode)) return null
  return { mode: m.mode, maint: Math.round(num(m.maint)) || 0, kg: round1(num(m.kg)), auto: m.auto === true, lean: m.lean === true, leanKg: round1(num(m.leanKg)) }
}

/**
 * Daily goals for a mode: calories from maintenance, protein and fat from body weight, the rest
 * in carbs. Water stays as given (`water`). With `lean` (kg, from a smart scale) protein follows
 * the lean mass instead, and maintenance, when not given, is worked out from it.
 * Returns { kcal, p, c, f, water }.
 */
export function goalsForMode({ mode, kg, maint, water = 2500, lean = 0 }) {
  const rule = MODE_RULES[mode] || MODE_RULES.maintain
  const w = num(kg)
  const l = num(lean)
  const m = num(maint) || (l > 0 ? leanMaint(l) : Math.round(w * MAINT_PER_KG))
  const kcal = Math.round(m * rule.kcal / 10) * 10
  const p = Math.round(l > 0 ? l * (LEAN_PROTEIN[mode] || LEAN_PROTEIN.maintain) : w * rule.p)
  const f = Math.round(w * rule.f)
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4))
  return { kcal, p, c, f, water: Math.round(num(water)) || 2500 }
}

/** How far the weight moves (kg) before goals that follow it are made again. */
export const AUTO_STEP_KG = 0.5

/**
 * The goals, with the defaults for any not set. With the mode set to follow your weight
 * (nutritionMode.auto), once the latest weight is AUTO_STEP_KG or more off the one the goals were
 * made for, calories, protein, carbs and fat are made again for it: maintenance scales with the
 * weight, the mode's rules do the rest (goalsForMode). Water stays yours.
 */
export function goalsOf(S) {
  const g = isMap(S?.nutritionGoals) ? S.nutritionGoals : {}
  const out = {}
  for (const [k, v] of Object.entries(DEFAULT_GOALS)) out[k] = Number(g[k]) > 0 ? Math.round(Number(g[k])) : v
  const m = modeOf(S)
  const kg = m?.auto ? weightKg(S) : 0
  // Weighty: following the scale's lean mass too, a change of it moves the goals as well.
  const lean = m?.auto && m.lean ? leanKgOf(S) : 0
  const leanMoved = lean > 0 && m.leanKg > 0 && Math.abs(lean - m.leanKg) >= AUTO_STEP_KG
  if (kg && m.kg && (Math.abs(kg - m.kg) >= AUTO_STEP_KG || leanMoved)) {
    const maint = m.maint ? Math.round(m.maint * (lean > 0 && m.leanKg > 0 ? leanMaint(lean) / leanMaint(m.leanKg) : kg / m.kg)) : 0
    Object.assign(out, goalsForMode({ mode: m.mode, kg, maint, water: out.water, lean }))
  }
  return out
}

/** Grams of each macro for a calorie goal and a split in percent of calories ({ p, c, f } adding to 100). */
export function macrosFromSplit(kcal, split) {
  const k = num(kcal)
  return { p: Math.round(k * num(split.p) / 100 / 4), c: Math.round(k * num(split.c) / 100 / 4), f: Math.round(k * num(split.f) / 100 / 9) }
}

/** 0…1 (can pass 1) of a goal reached; 0 with no goal. */
export const progressOf = (value, goal) => (goal > 0 ? num(value) / goal : 0)

// ---- supplements ----

/** One stored supplement read back, or null for a cleared or broken one. */
export function readSupp(e) {
  if (!isMap(e)) return null
  const name = cleanText(e.name, 60)
  if (!name) return null
  return {
    name,
    ...(cleanText(e.dose, 40) ? { dose: cleanText(e.dose, 40) } : {}),
    when: SUPP_TIMES.includes(e.when) ? e.when : 'any',
    order: Number.isFinite(Number(e.order)) ? Number(e.order) : 0,
    // Its reminder (lib/nutrition-reminders.js): a clock time, and the weekdays (none: every day).
    ...(/^([01]\d|2[0-3]):[0-5]\d$/.test(String(e.time || '')) ? { time: e.time } : {}),
    ...(Array.isArray(e.days) && e.days.some(d => Number.isInteger(d) && d >= 0 && d <= 6)
      ? { days: [...new Set(e.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort() } : {}),
    // Its stock (lib/nutrition-more.js suppStock): doses in the pack, counted down from a day.
    ...(Number.isInteger(Number(e.stock)) && Number(e.stock) > 0 && ISO.test(String(e.stockFrom || ''))
      ? { stock: Math.min(9999, Number(e.stock)), stockFrom: e.stockFrom } : {}),
  }
}

/** Your supplements, by time of day, then in the order you made them. */
export function supplementsOf(S) {
  const map = isMap(S?.supplements) ? S.supplements : {}
  const out = []
  for (const [id, e] of Object.entries(map)) {
    const s = readSupp(e)
    if (s) out.push({ id, ...s, _ts: num(e._ts) })
  }
  return out.sort((a, b) => SUPP_TIMES.indexOf(a.when) - SUPP_TIMES.indexOf(b.when) || a.order - b.order || a.name.localeCompare(b.name))
}

export const suppKey = (d, id) => d + ':' + id

/** Whether supplement `id` was ticked off on `d`. */
export function suppTaken(S, d, id) {
  const e = isMap(S?.suppLog) ? S.suppLog[suppKey(d, id)] : null
  return isMap(e) && e.d === d && e.s === id
}

/** S.suppLog with supplement `id` ticked (or not) on `d`. */
export function withSuppTaken(map, d, id, taken, now = Date.now()) {
  return withStamped(map, suppKey(d, id), taken ? { d, s: id, at: now } : null, now)
}

/** { taken, total } of the supplements on `d`. */
export function suppProgress(S, d) {
  const list = supplementsOf(S)
  return { taken: list.filter(s => suppTaken(S, d, s.id)).length, total: list.length }
}

// ---- water ----

/** Millilitres drunk on `d`. */
export function waterOn(S, d) {
  const e = isMap(S?.water) ? S.water[d] : null
  return isMap(e) ? Math.round(num(e.ml)) : 0
}

/** S.water with `d` set to `ml` (never below 0). */
export function withWater(map, d, ml, now = Date.now()) {
  const v = Math.max(0, Math.min(20000, Math.round(num(ml))))
  return withStamped(map, d, v > 0 ? { ml: v } : null, now)
}

// ---- days ----

/** `iso` moved by `n` days. */
export function shiftDay(iso, n) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + n))
  return dt.toISOString().slice(0, 10)
}

/** The average daily totals over the days in [from, to] that have entries, and how many those are. */
export function averageTotals(S, from, to) {
  const byDay = new Map()
  for (const e of entriesOf(S)) {
    if (e.d < from || e.d > to) continue
    if (!byDay.has(e.d)) byDay.set(e.d, [])
    byDay.get(e.d).push(entryTotals(e))
  }
  const days = [...byDay.values()].map(sumTotals)
  if (!days.length) return { days: 0, kcal: 0, p: 0, c: 0, f: 0 }
  const sum = sumTotals(days)
  return { days: days.length, kcal: Math.round(sum.kcal / days.length), p: round1(sum.p / days.length), c: round1(sum.c / days.length), f: round1(sum.f / days.length) }
}
