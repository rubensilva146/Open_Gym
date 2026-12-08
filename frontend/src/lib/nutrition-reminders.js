// Reminders and the day's agenda for the nutrition diary (lib/nutrition.js): water through the day,
// and each supplement at its own time on its own weekdays.
//
//   S.nutritionReminders = { water: { on, from: 'HH:MM', to: 'HH:MM', every: <minutes> }, supps: { on } }
//   a supplement's schedule: S.supplements[id].time = 'HH:MM' (none: no reminder, "any time"),
//                            S.supplements[id].days = [0..6] (Sunday 0; missing or empty: every day)
//
// On the phones they are local notifications, queued by lib/mobile.js syncReminder for today and
// tomorrow and requeued after every save and on every return to the app. So a supplement ticked
// off, or the water goal reached, drops what was still queued for today. A browser has no way to
// ring while the page is closed: the agenda still shows there.
//
// Phase 2 (docs/WEIGHTY_ROADMAP.md) adds two more, each its own switch:
//   protein: { on, at: 'HH:MM' }   one alert at that time when the day's protein is short of the goal
//   meals:   { on }                eat 60 minutes before a workout planned at a time, and 90 after it
//
// Pure: no store, no plugin. `t` is handed in so the words are translated where they are shown.
import { supplementsOf, suppTaken, waterOn, dayTotals } from './nutrition.js'
import { goalsOn } from './nutrition-plus.js'
import { dayPlanOf } from './training-menu.js'

export const NUTRITION_WINDOW_DAYS = 2
export const WATER_ID_BASE = 5000
export const SUPP_ID_BASE = 5100
export const SLOTS_PER_DAY = 48
export const PROTEIN_ID_BASE = 5300
export const MEALTIME_ID_BASE = 5310
export const MEAL_SLOTS_PER_DAY = 48
export const MEAL_BEFORE = 60
export const MEAL_AFTER = 90
export const DEFAULT_PROTEIN_AT = '19:00'
export const WATER_EVERY_CHOICES = [60, 90, 120, 180]
export const DEFAULT_WATER = { on: false, from: '08:00', to: '22:00', every: 120 }
export const NUTRITION_PUSH = {
  waterTitle: 'Time for water',
  waterBody: '{0} of {1} ml so far today. A glass now?',
  suppTitle: 'Supplements',
  suppBody: 'Time for: {0}',
  proteinTitle: 'Protein',
  proteinBody: '{0} g of protein still to go today.',
  preTitle: 'Eat before training',
  preBody: '{0} at {1}. A meal or a snack now gives you the energy.',
  postTitle: 'Eat after training',
  postBody: 'Protein and carbs now help you recover.',
}

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/

/** 'HH:MM' → minutes after midnight, or null. */
export const minutesOf = s => { const m = HHMM.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null }
/** Minutes after midnight → 'HH:MM'. */
export const hhmm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')

/** The reminder settings, with the defaults for anything not set. */
export function remindersOf(S) {
  const r = isMap(S?.nutritionReminders) ? S.nutritionReminders : {}
  const w = isMap(r.water) ? r.water : {}
  const from = minutesOf(w.from) ?? minutesOf(DEFAULT_WATER.from)
  let to = minutesOf(w.to) ?? minutesOf(DEFAULT_WATER.to)
  if (to <= from) to = Math.min(23 * 60 + 59, from + 60)
  const every = WATER_EVERY_CHOICES.includes(Number(w.every)) ? Number(w.every) : DEFAULT_WATER.every
  return {
    water: { on: w.on === true, from: hhmm(from), to: hhmm(to), every },
    supps: { on: isMap(r.supps) ? r.supps.on === true : false },
    protein: { on: isMap(r.protein) ? r.protein.on === true : false, at: hhmm(minutesOf(r.protein?.at) ?? minutesOf(DEFAULT_PROTEIN_AT)) },
    meals: { on: isMap(r.meals) ? r.meals.on === true : false },
  }
}

/** Whether any of the nutrition reminders is on. */
export const anyNutritionOn = r => !!(r && (r.water.on || r.supps.on || r.protein.on || r.meals.on))

/** The workouts planned at a time on `iso`, not yet done: [{ at: minutes, name }]. */
export function timedTraining(S, iso) {
  let items = []
  try { items = dayPlanOf(S, iso) } catch { return [] }
  return items.filter(x => x.at != null && !x.done).map(x => ({ at: x.at, name: x.name }))
}

/** The times of the water reminders in a day, as minutes after midnight. */
export function waterTimes(S) {
  const { water } = remindersOf(S)
  const from = minutesOf(water.from), to = minutesOf(water.to)
  const out = []
  for (let m = from; m <= to && out.length < SLOTS_PER_DAY; m += water.every) out.push(m)
  return out
}

/** A supplement's schedule read back: { time: minutes or null, days: Set of weekdays or null for every day }. */
export function scheduleOf(supp) {
  const time = minutesOf(supp?.time)
  const days = Array.isArray(supp?.days) ? supp.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6) : []
  return { time, days: days.length && days.length < 7 ? new Set(days) : null }
}

const weekdayOf = iso => new Date(iso + 'T12:00:00').getDay()

/** Whether supplement `supp` is planned on `iso` (its weekdays; every day when it has none). */
export const plannedOn = (supp, iso) => { const { days } = scheduleOf(supp); return !days || days.has(weekdayOf(iso)) }

/**
 * The day's agenda, in time order: each supplement with a time on a day it is planned, then the
 * water reminders when they are on. [{ at: minutes, kind: 'supp' | 'water', id?, name?, dose?, done }]
 * Supplements without a time come last, under `at: null`.
 */
export function agendaOn(S, iso) {
  const items = []
  for (const s of supplementsOf(S)) {
    if (!plannedOn(s, iso)) continue
    const { time } = scheduleOf(s)
    items.push({ at: time, kind: 'supp', id: s.id, name: s.name, ...(s.dose ? { dose: s.dose } : {}), done: suppTaken(S, iso, s.id) })
  }
  const r = remindersOf(S)
  if (r.water.on) {
    const goal = goalsOn(S, iso).water
    const drunk = waterOn(S, iso)
    const times = waterTimes(S)
    // Spread over the slots, each one is "done" once the water drunk has reached its share.
    times.forEach((at, i) => items.push({ at, kind: 'water', done: goal > 0 && drunk >= goal * (i + 1) / times.length }))
  }
  if (r.protein.on) {
    const goal = goalsOn(S, iso).p
    const had = dayTotals(S, iso).p
    items.push({ at: minutesOf(r.protein.at), kind: 'protein', left: Math.max(0, Math.round(goal - had)), done: had >= goal })
  }
  if (r.meals.on) {
    for (const x of timedTraining(S, iso)) {
      if (x.at - MEAL_BEFORE >= 0) items.push({ at: x.at - MEAL_BEFORE, kind: 'pre', name: x.name, done: false })
      if (x.at + MEAL_AFTER < 24 * 60) items.push({ at: x.at + MEAL_AFTER, kind: 'post', name: x.name, done: false })
    }
  }
  const rank = it => (it.kind === 'supp' ? 0 : 1)
  return items.sort((a, b) => {
    if (a.at == null || b.at == null) return (a.at == null) - (b.at == null)
    return a.at - b.at || rank(a) - rank(b)
  })
}

const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')

/**
 * The local notifications for today and tomorrow: one per water slot not yet in the past while the
 * day's goal is not reached, and one per time of day that has supplements planned and not ticked
 * off (several at the same time share one notification). `extra.route` opens the diary.
 */
const fill = (s, ...a) => a.reduce((v, x, i) => v.replaceAll('{' + i + '}', x), s)
export function buildNutritionNotifications(S, now = new Date(), { t = fill, fmt = n => String(n) } = {}) {
  const r = remindersOf(S)
  if (!anyNutritionOn(r)) return []
  const out = []
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  for (let offset = 0; offset < NUTRITION_WINDOW_DAYS; offset++) {
    const day = new Date(base)
    day.setDate(base.getDate() + offset)
    const iso = isoOf(day)
    const at = m => { const d = new Date(day); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d }
    const goal = goalsOn(S, iso).water
    if (r.water.on) {
      const drunk = waterOn(S, iso)
      if (!(goal > 0 && drunk >= goal)) {
        waterTimes(S).forEach((m, i) => {
          const when = at(m)
          if (when <= now) return
          out.push({
            id: WATER_ID_BASE + offset * SLOTS_PER_DAY + i,
            title: t(NUTRITION_PUSH.waterTitle),
            body: t(NUTRITION_PUSH.waterBody, fmt(drunk), fmt(goal)),
            schedule: { at: when, allowWhileIdle: true },
            extra: { route: '/nutrition' },
          })
        })
      }
    }
    if (r.supps.on) {
      const byTime = new Map()
      for (const s of supplementsOf(S)) {
        const { time } = scheduleOf(s)
        if (time == null || !plannedOn(s, iso) || suppTaken(S, iso, s.id)) continue
        if (!byTime.has(time)) byTime.set(time, [])
        byTime.get(time).push(s.dose ? `${s.name} (${s.dose})` : s.name)
      }
      ;[...byTime.entries()].sort((a, b) => a[0] - b[0]).slice(0, SLOTS_PER_DAY).forEach(([m, names], i) => {
        const when = at(m)
        if (when <= now) return
        out.push({
          id: SUPP_ID_BASE + offset * SLOTS_PER_DAY + i,
          title: t(NUTRITION_PUSH.suppTitle),
          body: t(NUTRITION_PUSH.suppBody, names.join(', ')),
          schedule: { at: when, allowWhileIdle: true },
          extra: { route: '/nutrition' },
        })
      })
    }
    if (r.protein.on) {
      const left = Math.round(goalsOn(S, iso).p - dayTotals(S, iso).p)
      const when = at(minutesOf(r.protein.at))
      if (left > 0 && when > now) out.push({
        id: PROTEIN_ID_BASE + offset,
        title: t(NUTRITION_PUSH.proteinTitle),
        body: t(NUTRITION_PUSH.proteinBody, fmt(left)),
        schedule: { at: when, allowWhileIdle: true },
        extra: { route: '/nutrition' },
      })
    }
    if (r.meals.on) {
      timedTraining(S, iso).slice(0, MEAL_SLOTS_PER_DAY / 2).forEach((x, i) => {
        const pre = at(Math.max(0, x.at - MEAL_BEFORE)), post = at(Math.min(24 * 60 - 1, x.at + MEAL_AFTER))
        const id = MEALTIME_ID_BASE + offset * MEAL_SLOTS_PER_DAY + i * 2
        if (pre > now) out.push({ id, title: t(NUTRITION_PUSH.preTitle), body: t(NUTRITION_PUSH.preBody, x.name || t('Workout'), hhmm(x.at)), schedule: { at: pre, allowWhileIdle: true }, extra: { route: '/nutrition' } })
        if (post > now) out.push({ id: id + 1, title: t(NUTRITION_PUSH.postTitle), body: t(NUTRITION_PUSH.postBody), schedule: { at: post, allowWhileIdle: true }, extra: { route: '/nutrition' } })
      })
    }
  }
  return out
}

/** Every id this can ever queue, so a resync cancels them all first. */
export const ALL_NUTRITION_IDS = [
  ...Array.from({ length: NUTRITION_WINDOW_DAYS * SLOTS_PER_DAY }, (_, i) => ({ id: WATER_ID_BASE + i })),
  ...Array.from({ length: NUTRITION_WINDOW_DAYS * SLOTS_PER_DAY }, (_, i) => ({ id: SUPP_ID_BASE + i })),
  ...Array.from({ length: NUTRITION_WINDOW_DAYS }, (_, i) => ({ id: PROTEIN_ID_BASE + i })),
  ...Array.from({ length: NUTRITION_WINDOW_DAYS * MEAL_SLOTS_PER_DAY }, (_, i) => ({ id: MEALTIME_ID_BASE + i })),
]
