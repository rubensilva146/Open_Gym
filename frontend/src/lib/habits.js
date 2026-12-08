// Habits, phase 5 of docs/WEIGHTY_ROADMAP.md:
//
//   87  daily checklist     the day's few things, ticked off by what you log: train (or rest
//                           actively), protein, water, supplements, steps, and habits of your own
//         S.habits   = { '<id>': { name, _ts } }                 stamped map
//         S.habitLog = { '<date>:<id>': { d, h, _ts } }          stamped map, a habit ticked on a day
//   89  active rest         on a day without training, an easy suggestion that changes day to day
//   90  step goal           S.stepGoal (steps a day, 0 = off); the steps come from the phone's health
//                           store or are typed in: S.steps = { '<date>': { n, _ts } } stamped map
//   17  quick workout       a short session made up on the spot from the time, the kit and the focus
//   78  smart rest          the rest after a set follows how hard it was (S.smartRest)
//   93  strength test       a heavy set of each main lift at about 85 % of its estimated 1RM
//
// Pure: no React, no store.
import { goalsOn, trainingDay } from './nutrition-plus.js'
import { dayTotals, waterOn, supplementsOf, suppTaken, withStamped } from './nutrition.js'
import { plannedOn } from './nutrition-reminders.js'
import { doneOn } from './training-menu.js'
import { e1rmSeries } from './onerm.js'
import { workoutDay } from './history.js'

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const NAME_MAX = 60
export const DEFAULT_STEP_GOAL = 8000

// ---------- 78: smart rest ----------

/**
 * The rest after a work set, from the planned rest `base` and how hard the set was: a heavy set
 * (5 reps or fewer, or 1 rep or less in reserve, RPE 9 or more) rests 30 % longer, a light one
 * (12 reps or more, and 3 or more in reserve when that is known) 25 % shorter. To 15 seconds.
 */
export function smartRestSec(base, set) {
  const b = Number(base) || 0
  if (b <= 0 || !set) return b
  const r = Number(set.r) || 0
  const rir = set.rir != null ? Number(set.rir) : set.rpe != null ? 10 - Number(set.rpe) : null
  const heavy = (r > 0 && r <= 5) || (rir != null && rir <= 1)
  const light = r >= 12 && (rir == null || rir >= 3)
  const k = heavy ? 1.3 : light ? 0.75 : 1
  return Math.max(15, Math.round(b * k / 15) * 15)
}

// ---------- 90: steps ----------

export const stepGoalOf = S => { const g = Number(S?.stepGoal); return Number.isFinite(g) && g >= 0 ? Math.min(100000, Math.round(g)) : 0 }
/** Steps on `d`: the larger of what you typed and what the phone counted (`health`). */
export function stepsOn(S, d, health = 0) {
  const e = isMap(S?.steps) ? S.steps[d] : null
  return Math.max(isMap(e) ? Math.round(Number(e.n) || 0) : 0, Math.round(Number(health) || 0))
}
export const withSteps = (map, d, n, now = Date.now()) => withStamped(map, d, n > 0 ? { n: Math.min(200000, Math.round(n)) } : null, now)

// ---------- 89: active rest ----------

export const ACTIVE_REST = [
  { sport: 'hike', min: 30, name: 'A 30-minute walk' },
  { sport: 'yoga', min: 15, name: '15 minutes of mobility' },
  { sport: 'ride', min: 20, name: '20 minutes of easy cycling' },
  { sport: 'yoga', min: 20, name: '20 minutes of yoga or stretching' },
  { sport: 'swim', min: 20, name: 'An easy 20-minute swim' },
]
/** The suggestion for `d`: a different one each day, the same all day. */
export function activeRestFor(d) {
  const n = Math.round(new Date(d + 'T12:00:00').getTime() / 86400e3)
  return ACTIVE_REST[((n % ACTIVE_REST.length) + ACTIVE_REST.length) % ACTIVE_REST.length]
}

// ---------- 87: the checklist ----------

/** Your own habits, by name: [{ id, name }]. */
export function habitsOf(S) {
  const map = isMap(S?.habits) ? S.habits : {}
  return Object.entries(map).filter(([, h]) => isMap(h) && typeof h.name === 'string' && h.name.trim())
    .map(([id, h]) => ({ id, name: h.name.trim().slice(0, NAME_MAX) })).sort((a, b) => a.name.localeCompare(b.name))
}
export const habitKey = (d, id) => d + ':' + id
export function habitDone(S, d, id) {
  const e = isMap(S?.habitLog) ? S.habitLog[habitKey(d, id)] : null
  return isMap(e) && e.d === d && e.h === id
}
export const withHabitDone = (map, d, id, done, now = Date.now()) => withStamped(map, habitKey(d, id), done ? { d, h: id } : null, now)

/**
 * The day's checklist: [{ id, kind, done, … }] in a fixed order.
 *   train   a workout or activity planned: done once something is logged
 *   rest    no training: the active-rest suggestion (`rest`), done once an activity is logged
 *   protein, water   with the Nutrition module (`nutrition`): `have` and `goal`
 *   supps   with supplements planned that day: `have` and `goal` (counts)
 *   steps   with a step goal: `have` and `goal`
 *   habit   each of your own: `name`, `hid`
 */
export function checklistOn(S, d, { nutrition = false, healthSteps = 0 } = {}) {
  const out = []
  const done = doneOn(S, d)
  const logged = done.workouts.length + done.activities.length > 0
  if (trainingDay(S, d)) out.push({ id: 'train', kind: 'train', done: logged })
  else out.push({ id: 'rest', kind: 'rest', rest: activeRestFor(d), done: done.activities.length > 0 })
  if (nutrition) {
    const g = goalsOn(S, d)
    const tot = dayTotals(S, d)
    out.push({ id: 'protein', kind: 'protein', have: Math.round(tot.p), goal: g.p, done: g.p > 0 && tot.p >= g.p })
    const w = waterOn(S, d)
    out.push({ id: 'water', kind: 'water', have: w, goal: g.water, done: g.water > 0 && w >= g.water })
    const supps = supplementsOf(S).filter(s => plannedOn(s, d))
    if (supps.length) {
      const taken = supps.filter(s => suppTaken(S, d, s.id)).length
      out.push({ id: 'supps', kind: 'supps', have: taken, goal: supps.length, done: taken >= supps.length })
    }
  }
  const sg = stepGoalOf(S)
  if (sg > 0) { const n = stepsOn(S, d, healthSteps); out.push({ id: 'steps', kind: 'steps', have: n, goal: sg, done: n >= sg }) }
  for (const h of habitsOf(S)) out.push({ id: 'h:' + h.id, kind: 'habit', hid: h.id, name: h.name, done: habitDone(S, d, h.id) })
  return out
}

// ---------- 17: quick workout ----------

export const QUICK_MINUTES = [15, 30, 45, 60]
export const QUICK_EQUIP = ['bodyweight', 'dumbbells', 'gym']
export const QUICK_FOCUS = ['full', 'upper', 'lower']
// Catalogue exercises by movement and kit (lib/exercises-data.js ids).
const POOL = {
  bodyweight: { push: ['0662', '2921', '1311', '0283'], pull: ['0499', '0652', '1326', '3436'], squat: ['3948', '1197', '1064', '0514'], hinge: ['0612', '1460', '3561'], arms: ['0129', '0283'], core: ['0276', '0274', '1241'], cond: ['1160', '0630'] },
  dumbbells: { push: ['0289', '0314', '0426', '0334'], pull: ['0293', '1236'], squat: ['1760', '0413'], hinge: ['1459', '0336'], arms: ['0294', '0313'], core: ['0276', '0274', '1241'], cond: ['1160', '0630'] },
  gym: { push: ['0025', '1162', '0314', '0334'], pull: ['0027', '0861', '0198'], squat: ['0043', '2224'], hinge: ['0032', '0085'], arms: ['0294', '0313'], core: ['0276', '0274', '1241'], cond: ['1160', '0630'] },
}
const ORDER = {
  full: ['squat', 'push', 'pull', 'hinge', 'core', 'cond', 'arms'],
  upper: ['push', 'pull', 'push', 'pull', 'arms', 'core', 'cond'],
  lower: ['squat', 'hinge', 'squat', 'hinge', 'core', 'cond', 'core'],
}
const COUNT = { 15: 3, 30: 5, 45: 6, 60: 7 }
const REPS = { bodyweight: 12, dumbbells: 10, gym: 8 }

/** A quick session: [{ id, sets, reps }], varied by `seed` (a day number, say). */
export function quickWorkout({ minutes = 30, equip = 'dumbbells', focus = 'full', seed = 0 } = {}) {
  const pool = POOL[equip] || POOL.dumbbells
  const order = (ORDER[focus] || ORDER.full).slice(0, COUNT[minutes] || 5)
  const used = new Set()
  const ex = []
  order.forEach((pattern, i) => {
    const list = pool[pattern]
    let id = null
    for (let k = 0; k < list.length; k++) { const c = list[(seed + i + k) % list.length]; if (!used.has(c)) { id = c; break } }
    if (!id) return
    used.add(id)
    ex.push({ id, sets: minutes <= 15 ? 2 : 3, reps: pattern === 'cond' ? 10 : pattern === 'core' ? 12 : REPS[equip] || 10 })
  })
  return ex
}

// ---------- 93: strength test ----------

export const TEST_NAME = 'Strength test'
export const TEST_EVERY_WEEKS = 8

/** A test session: one heavy set of 5 of each lift at about 85 % of its estimated 1RM. */
export function strengthTest(S, lifts, step = S?.unit === 'lb' ? 5 : 2.5) {
  return (lifts || []).map(id => {
    const series = e1rmSeries(S, id)
    const best = series.length ? Math.max(...series.map(p => p.y)) : 0
    return best > 0 ? { id, sets: 1, reps: 5, weight: Math.round(best * 0.85 / step) * step } : null
  }).filter(Boolean)
}

/** The day of the last test (a workout from the test routine), or null. */
export function lastTest(S, routineId = 'strength-test') {
  let d = null
  for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
    const from = [...(Array.isArray(w?.routineIds) ? w.routineIds : [w?.routineId]), ...(Array.isArray(w?.entries) ? w.entries.map(e => e?.rid) : [])]
    if (from.includes(routineId) || w?.name === TEST_NAME) { const x = workoutDay(w); if (x && (!d || x > d)) d = x }
  }
  return d
}

/** A routine for S.routines, kept in the archive folder so it never clutters the lists. */
export const makeRoutine = (id, name, ex) => ({ id, name, folder: 'Archive', ex })
