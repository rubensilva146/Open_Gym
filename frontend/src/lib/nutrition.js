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

/** The goals, with the defaults for any not set. */
export function goalsOf(S) {
  const g = isMap(S?.nutritionGoals) ? S.nutritionGoals : {}
  const out = {}
  for (const [k, v] of Object.entries(DEFAULT_GOALS)) out[k] = Number(g[k]) > 0 ? Math.round(Number(g[k])) : v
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
