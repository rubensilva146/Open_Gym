// Nutrition, Weighty's first additions (docs/WEIGHTY_ROADMAP.md, phase 1):
//
//  - Favourite meals: a meal you eat often, saved once and logged again with one tap. Stored like
//    the diary, one stamped entry per favourite, so it syncs entry by entry (lib/sync-merge.js):
//      S.mealFavs = { '<id>': { name, items: [entry without its day, meal and time], _ts } }
//    The items are copies, like the diary's: editing a food later never changes a favourite.
//
//  - Training-day calories: more food on a day you train, less on a rest day. A plain setting,
//      S.nutritionDayAdjust = { train: kcal, rest: kcal }   both 0 or more, 0 = off
//    The difference goes to carbohydrates (4 kcal a gram); protein and fat stay as set.
//    Phase 2 adds to the same setting:
//      water: ml added on a training day (0 = off)
//      cycle: true for carb cycling, a quarter more carbs on a training day and a quarter less on a
//             rest day, with fat moved the other way so the calories stay where they were
//    A day counts as training when a workout or activity is logged that day, or one is planned
//    (lib/training-menu.js dayPlanOf: the week plan and the Today items).
//
// Pure: no React, no store.

import { readEntry, sumTotals, entryTotals, entriesOn, goalsOf, MEALS } from './nutrition.js'
import { dayPlanOf, doneOn } from './training-menu.js'

const isMap = x => !!x && typeof x === 'object' && !Array.isArray(x)
const num = x => (Number.isFinite(Number(x)) ? Number(x) : 0)
export const FAV_NAME_MAX = 40
export const FAV_ITEMS_MAX = 30
export const ADJUST_MAX = 2000
const PLACEHOLDER_DAY = '2000-01-01'

// ---------- favourite meals ----------

/** One item of a favourite read back (an entry without its day, meal and time), or null. */
function readItem(x) {
  const e = readEntry({ ...(isMap(x) ? x : {}), d: PLACEHOLDER_DAY, meal: 'snacks' })
  if (!e) return null
  const { d, meal, at, ...item } = e // eslint-disable-line no-unused-vars
  return item
}

/** One stored favourite read back, or null for a removed or broken one. */
export function readFav(x) {
  if (!isMap(x)) return null
  const name = String(x.name || '').trim().slice(0, FAV_NAME_MAX)
  const items = (Array.isArray(x.items) ? x.items : []).map(readItem).filter(Boolean).slice(0, FAV_ITEMS_MAX)
  if (!name || !items.length) return null
  return { name, items }
}

/** Every favourite, by name, as { id, name, items, totals }. */
export function favsOf(S) {
  const map = isMap(S?.mealFavs) ? S.mealFavs : {}
  const out = []
  for (const [id, x] of Object.entries(map)) {
    const f = readFav(x)
    if (f) out.push({ id, ...f, totals: favTotals(f) })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** What a favourite adds to the day. */
export const favTotals = fav => sumTotals((fav?.items || []).map(entryTotals))

/** A favourite made of one meal of one day, or null when that meal is empty. */
export function favFromMeal(S, d, meal, name) {
  const items = entriesOn(S, d).filter(e => e.meal === meal).map(readItem).filter(Boolean).slice(0, FAV_ITEMS_MAX)
  const clean = String(name || '').trim().slice(0, FAV_NAME_MAX)
  return items.length && clean ? { name: clean, items } : null
}

/** A favourite logged into `meal` of day `d`: [id, entry] pairs, new ids from `newId`. */
export function favEntries(fav, { d, meal, newId, now = Date.now() }) {
  const m = MEALS.includes(meal) ? meal : 'snacks'
  return (fav?.items || []).map((item, i) => [newId(), { ...item, d, meal: m, at: now + i }])
}

// ---------- training-day calories ----------

/** The two adjustments, each a whole number of kcal from 0 to ADJUST_MAX. */
export function dayAdjustOf(S) {
  const a = isMap(S?.nutritionDayAdjust) ? S.nutritionDayAdjust : {}
  const clean = v => Math.min(ADJUST_MAX, Math.max(0, Math.round(num(v))))
  return { train: clean(a.train), rest: clean(a.rest), water: clean(a.water), cycle: a.cycle === true }
}

/** Whether `d` is a training day: something logged that day, or planned for it. */
export function trainingDay(S, d) {
  const done = doneOn(S, d)
  if (done.workouts.length || done.activities.length) return true
  // A profile missing the plan's fields (an old backup, a test) has nothing planned.
  try { return dayPlanOf(S, d).length > 0 } catch { return false }
}

/**
 * The goals for one day: goalsOf with the training or rest adjustment applied.
 * `day` is 'train', 'rest' or null (no adjustment set), `delta` the kcal added (negative on rest).
 */
export function goalsOn(S, d, { active = 0 } = {}) {
  const day = goalsOnly(S, d)
  // Weighty: the active calories a watch counted that day (Health Connect, lib/vitals.js), added to
  // the calorie goal and to carbs, unless turned off (S.nutritionActive === false).
  const extra = S?.nutritionActive === false ? 0 : Math.min(ACTIVE_MAX, Math.max(0, Math.round(num(active))))
  if (!extra) return { ...day, active: 0 }
  return { ...day, kcal: day.kcal + extra, c: day.c + Math.round(extra / 4), active: extra }
}

/** Active calories counted at most (a marathon is about 3000). */
export const ACTIVE_MAX = 6000

function goalsOnly(S, d) {
  const base = goalsOf(S)
  const adj = dayAdjustOf(S)
  if (!adj.train && !adj.rest && !adj.water && !adj.cycle) return { ...base, day: null, delta: 0 }
  const train = trainingDay(S, d)
  const delta = train ? adj.train : -adj.rest
  const kcal = Math.max(0, base.kcal + delta)
  let c = Math.max(0, base.c + Math.round((kcal - base.kcal) / 4))
  let f = base.f
  if (adj.cycle) {
    // A quarter of the carbs moves; fat takes the calories back the other way (9 kcal a gram).
    const moved = Math.round(c * 0.25) * (train ? 1 : -1)
    c = Math.max(0, c + moved)
    f = Math.max(0, f - Math.round(moved * 4 / 9))
  }
  const water = base.water + (train ? adj.water : 0)
  return { ...base, kcal, c, f, water, day: train ? 'train' : 'rest', delta: kcal - base.kcal, cycle: adj.cycle }
}
