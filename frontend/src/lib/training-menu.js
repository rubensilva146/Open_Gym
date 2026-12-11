// The main menu's folders (Home → Today's training, Strength, Cardio, Stretching, Nutrition) and
// the training plan behind them: what is planned on which weekday, at what time.
//
//   S.trainingPlan = { '<id>': { kind, title?, routineId?, days?: [0..6], time?: 'HH:MM', min?, km?,
//                                remind?: true, order, _ts }, … }      what you plan to do, and when
//   S.trainingDone = { '<iso>:<id>': { d, id, _ts } }                  a planned item ticked off
//   S.routineKinds = { '<routineId>': { kind, _ts } }                  the folder a routine sits in
//
// All three are stamped maps (lib/sync-merge.js STAMPED_MAPS): a removal is a stamped empty entry.
//
// A kind belongs to one section: Strength (gym, CrossFit/WOD/HIIT, Hyrox), Cardio
// (run, swim, ride, row, walk) or Stretching (stretching, mobility). A routine
// with no kind set is guessed from its name, else it is a gym session.
//
// Today's training is every planned item on that weekday plus the routines the week plan (or the
// rotation) puts on that day, in time order, the untimed ones last. Cardio and stretching are
// ticked off with an activity (lib/activities.js), so they show in History and the recovery map.
//
// Pure: no store, no plugin. `t` is handed in where words are made.
import { effectiveRoutines } from './history.js'
import { activitiesOn } from './activities.js'

import { STARTER_PLANS } from '../../../api/coach/core/starter-plans.js'
import { planSessionsOn, sessionDay } from './cardio-plans.js'

export const SECTIONS = ['today', 'strength', 'cardio', 'stretch', 'nutrition']
export const SECTION_LABEL = {
  today: 'Today', strength: 'Strength training', cardio: 'Cardio', stretch: 'Stretching', nutrition: 'Nutrition',
}
export const SECTION_ICON = { today: 'calendar', strength: 'dumbbell', cardio: 'figureRun', stretch: 'stretch', nutrition: 'apple' }
export const SECTION_TINT = { today: 'var(--acc)', strength: 'var(--orange)', cardio: 'var(--red)', stretch: 'var(--teal)', nutrition: 'var(--green)' }

export const KINDS = {
  strength: ['gym', 'wod', 'hyrox'],
  cardio: ['run', 'swim', 'ride', 'row', 'walk'],
  stretch: ['stretching', 'mobility'],
}
export const KIND_LABEL = {
  gym: 'Gym training', wod: 'CrossFit/WOD/HIIT', hyrox: 'Hyrox',
  run: 'Running', swim: 'Swimming', ride: 'Cycling', row: 'Rowing', walk: 'Walking',
  stretching: 'Stretching', mobility: 'Mobility', yoga: 'Yoga & pilates',
}
export const KIND_ICON = {
  gym: 'dumbbell', wod: 'kettlebell', hyrox: 'flame',
  run: 'figureRun', swim: 'swim', ride: 'bike', row: 'arm', walk: 'steps',
  stretching: 'stretch', mobility: 'person', yoga: 'sun',
}
// The activity (lib/activities.js SPORTS) a cardio or stretching kind is logged as.
export const KIND_SPORT = {
  run: 'run', swim: 'swim', ride: 'ride', row: 'row', walk: 'hike',
  stretching: 'yoga', mobility: 'yoga', yoga: 'yoga',
}
const ALL_KINDS = Object.values(KINDS).flat()
// Weighty: HIIT, CrossFit and functional became one division with WOD; what was set or planned
// as one of them reads as 'wod'; yoga & pilates went into Stretching.
const KIND_ALIAS = { hiit: 'wod', crossfit: 'wod', functional: 'wod', yoga: 'stretching' }
const aliasKind = k => KIND_ALIAS[k] || k

export const PLAN_ID_BASE = 5200
export const PLAN_WINDOW_DAYS = 2
export const PLAN_SLOTS_PER_DAY = 24
export const PLAN_PUSH = { title: 'Time to train', body: '{0}, at {1}' }

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/
const TITLE_MAX = 60

/** The section a kind belongs to, or null. */
export const sectionOfKind = kind => Object.keys(KINDS).find(s => KINDS[s].includes(kind)) || null

/** 'HH:MM' → minutes after midnight, or null. */
export const minutesOf = s => { const m = HHMM.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null }

// Words in a routine's name or folder that say what it is, when no kind was chosen for it.
const GUESS = [
  [/hyrox/i, 'hyrox'], [/cross\s?fit|\bwod\b|hiit|tabata|emom|amrap|funcional|functional/i, 'wod'],
  [/along|stretch|dehn|étire|estira/i, 'stretching'],
  [/mobili/i, 'mobility'], [/yoga|pilates/i, 'stretching'],
  [/corrida|running|\brun\b|jog/i, 'run'], [/nata[cç][aã]o|swim/i, 'swim'], [/bike|bicicleta|cycl|spinning/i, 'ride'],
  [/remo\b|rowing/i, 'row'], [/caminhada|walk/i, 'walk'],
]

/** The kind of a routine: the one chosen for it, else guessed from its name and folder, else 'gym'. */
export function kindOfRoutine(S, r) {
  if (!r) return 'gym'
  const set = aliasKind(isMap(S?.routineKinds) && isMap(S.routineKinds[r.id]) ? S.routineKinds[r.id].kind : null)
  if (ALL_KINDS.includes(set)) return set
  const text = (r.name || '') + ' ' + (r.folder || '')
  for (const [re, kind] of GUESS) if (re.test(text)) return kind
  return 'gym'
}

// The starter plans' routines (Settings → Load starter plan, the onboarding): their names are the
// canonical English ones and never translated, so a routine named like one came from there.
const STARTER_NAMES = new Set(Object.values(STARTER_PLANS).flatMap(p => p.routines.map(r => r[1])))

/** Whether a routine is one of the ready-made ones rather than one you made yourself. */
export const isStarterRoutine = r => r?.starter === true || STARTER_NAMES.has(String(r?.name || ''))

/** The routines of a section (strength, cardio or stretch), optionally of one kind, in Plan's order. Archived ones left out. */
export function routinesOf(S, section, kind = null) {
  return (Array.isArray(S?.routines) ? S.routines : [])
    .filter(r => r && r.id && !/^archive$/i.test(String(r.folder || '')))
    .filter(r => { const k = kindOfRoutine(S, r); return sectionOfKind(k) === section && (!kind || k === kind) })
}

/** One stored plan item read back, or null for a cleared or broken one. */
export function readPlanItem(e) {
  if (!isMap(e) || !ALL_KINDS.includes(aliasKind(e.kind))) return null
  const title = typeof e.title === 'string' ? e.title.trim().slice(0, TITLE_MAX) : ''
  const routineId = typeof e.routineId === 'string' && e.routineId ? e.routineId : null
  const days = Array.isArray(e.days) ? [...new Set(e.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : []
  const min = Math.round(Number(e.min))
  const km = Number(e.km)
  return {
    kind: aliasKind(e.kind),
    ...(title ? { title } : {}),
    ...(routineId ? { routineId } : {}),
    ...(days.length && days.length < 7 ? { days } : {}),
    ...(HHMM.test(String(e.time || '')) ? { time: e.time } : {}),
    ...(min > 0 && min <= 24 * 60 ? { min } : {}),
    ...(km > 0 && km < 1000 ? { km: Math.round(km * 100) / 100 } : {}),
    ...(e.remind === true ? { remind: true } : {}),
    order: Number(e.order) || 0,
  }
}

/** Every plan item, as { id, … }, by time then order. */
export function planItemsOf(S) {
  const map = isMap(S?.trainingPlan) ? S.trainingPlan : {}
  const out = []
  for (const [id, e] of Object.entries(map)) { const it = readPlanItem(e); if (it) out.push({ id, ...it }) }
  return out.sort((a, b) => (minutesOf(a.time) ?? 1e4) - (minutesOf(b.time) ?? 1e4) || a.order - b.order)
}

/** The map with `id` set to `value` (read back) and stamped `now`; null clears it with a stamped empty entry. */
export function withPlanItem(map, id, value, now = Date.now()) {
  const clean = value ? readPlanItem(value) : null
  return { ...(isMap(map) ? map : {}), [id]: clean ? { ...clean, _ts: now } : { _ts: now } }
}

/** S.routineKinds with routine `id` put in `kind`. */
export const withRoutineKind = (map, id, kind, now = Date.now()) => ({ ...(isMap(map) ? map : {}), [id]: { kind, _ts: now } })

const weekdayOf = iso => new Date(iso + 'T12:00:00').getDay()
/** Whether a plan item is planned on `iso` (its weekdays; every day when it has none). */
export const plannedOn = (it, iso) => !it.days || it.days.includes(weekdayOf(iso))

/** Whether a plan item was ticked off on `iso`. */
export const planDone = (S, iso, id) => {
  const e = isMap(S?.trainingDone) ? S.trainingDone[iso + ':' + id] : null
  return isMap(e) && e.d === iso
}
/** S.trainingDone with item `id` on `iso` ticked off (or not). */
export function withPlanDone(map, iso, id, done, now = Date.now()) {
  return { ...(isMap(map) ? map : {}), [iso + ':' + id]: done ? { d: iso, id, _ts: now } : { _ts: now } }
}

const routineDoneOn = (S, iso, routineId) => (Array.isArray(S?.workouts) ? S.workouts : [])
  .some(w => w && w.d === iso && (Array.isArray(w.routineIds) ? w.routineIds : [w.routineId]).includes(routineId))

/**
 * Everything planned on `iso`, in time order (untimed last):
 *   [{ key, at: minutes | null, kind, section, name, routine?, item?, fromWeek?, done }]
 * `item` is a plan item; `fromWeek` a routine the week plan or the rotation puts on that day
 * without a plan item of its own. A routine is done once a workout of it is logged that day.
 */
export function dayPlanOf(S, iso, today = localToday()) {
  const routines = Array.isArray(S?.routines) ? S.routines : []
  const byId = id => routines.find(r => r.id === id) || null
  const out = []
  const seen = new Set()
  for (const it of planItemsOf(S)) {
    if (!plannedOn(it, iso)) continue
    const routine = it.routineId ? byId(it.routineId) : null
    if (routine) seen.add(routine.id)
    out.push({
      key: 'p:' + it.id, at: minutesOf(it.time), kind: it.kind, section: sectionOfKind(it.kind),
      name: it.title || routine?.name || '', routine, item: it,
      done: planDone(S, iso, it.id) || (!!routine && routineDoneOn(S, iso, routine.id)),
    })
  }
  // The cardio plans' sessions (lib/cardio-plans.js): ticked off by logging them.
  for (const x of planSessionsOn(S, iso, today, KINDS.cardio)) {
    out.push({
      key: 'c:' + x.kind + ':' + x.session.key, at: null, kind: x.kind, section: 'cardio',
      name: x.session.title, planSession: x, done: !!x.done,
    })
  }
  for (const r of effectiveRoutines(S, iso)) {
    if (!r || seen.has(r.id)) continue
    seen.add(r.id)
    const kind = kindOfRoutine(S, r)
    out.push({ key: 'w:' + r.id, at: null, kind, section: sectionOfKind(kind), name: r.name, routine: r, fromWeek: true, done: routineDoneOn(S, iso, r.id) })
  }
  return out.sort((a, b) => (a.at ?? 1e4) - (b.at ?? 1e4))
}

/** What was done on `iso` outside the plan: workouts logged and activities, for the day's list. */
export function doneOn(S, iso) {
  const workouts = (Array.isArray(S?.workouts) ? S.workouts : []).filter(w => w && w.d === iso)
  return { workouts, activities: activitiesOn(S, iso) }
}

/**
 * Weighty, Home's sections grid: for each section what is left of today's plan (names), whether
 * something of it was done today (planned and ticked off, a workout of one of its routines, or an
 * activity of its sports), and the cardio kilometres done today.
 */
export function sectionsToday(S, iso) {
  const plan = dayPlanOf(S, iso)
  const done = doneOn(S, iso)
  const routines = new Map((Array.isArray(S?.routines) ? S.routines : []).filter(r => r && r.id).map(r => [r.id, r]))
  const out = {}
  for (const section of Object.keys(KINDS)) {
    const mine = plan.filter(x => x.section === section)
    const sports = new Set(KINDS[section].map(k => KIND_SPORT[k]).filter(Boolean))
    const acts = done.activities.filter(a => a && (section === 'cardio' ? sports.has(a.sport) && a.sport !== 'yoga' : section === 'stretch' ? a.sport === 'yoga' : false))
    const wos = done.workouts.filter(w => { const r = routines.get((Array.isArray(w.routineIds) ? w.routineIds : [w.routineId])[0]); return r ? sectionOfKind(kindOfRoutine(S, r)) === section : section === 'strength' })
    out[section] = {
      left: mine.filter(x => !x.done).map(x => x.name).filter(Boolean),
      done: mine.some(x => x.done) || acts.length > 0 || wos.length > 0,
      km: Math.round(acts.reduce((n, a) => n + (Number(a.km) > 0 ? Number(a.km) : 0), 0) * 10) / 10,
    }
  }
  return out
}

/** The activity a cardio or stretching item is logged as when ticked off. */
export function activityFor(it, iso, tr = s => s) {
  return {
    d: iso, sport: KIND_SPORT[it.kind] || 'other', min: it.min || 30, ...(it.km ? { km: it.km } : {}),
    title: it.title || tr(KIND_LABEL[it.kind]), at: Date.now(), src: 'manual',
  }
}

const localToday = () => isoOf(new Date())
const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
const fill = (s, ...a) => a.reduce((v, x, i) => v.replaceAll('{' + i + '}', x), s)

/**
 * The local notifications for today and tomorrow: one per timed plan item with its reminder on,
 * not yet done and not in the past. `extra.route` opens Today's training.
 */
export function buildPlanNotifications(S, now = new Date(), { t = fill } = {}) {
  const out = []
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  for (let offset = 0; offset < PLAN_WINDOW_DAYS; offset++) {
    const day = new Date(base)
    day.setDate(base.getDate() + offset)
    const iso = isoOf(day)
    dayPlanOf(S, iso).filter(x => x.item?.remind && x.at != null && !x.done).slice(0, PLAN_SLOTS_PER_DAY).forEach((x, i) => {
      const when = new Date(day)
      when.setHours(Math.floor(x.at / 60), x.at % 60, 0, 0)
      if (when <= now) return
      out.push({
        id: PLAN_ID_BASE + offset * PLAN_SLOTS_PER_DAY + i,
        title: t(PLAN_PUSH.title),
        body: t(PLAN_PUSH.body, x.name || t(KIND_LABEL[x.kind]), x.item.time),
        schedule: { at: when, allowWhileIdle: true },
        extra: { route: '/train/today' },
      })
    })
  }
  return out
}

/** Whether any plan item asks for a reminder. */
export const planRemindersOn = S => planItemsOf(S).some(it => it.remind && it.time)

/** Every id this can ever queue, so a resync cancels them all first. */
export const ALL_PLAN_IDS = Array.from({ length: PLAN_WINDOW_DAYS * PLAN_SLOTS_PER_DAY }, (_, i) => ({ id: PLAN_ID_BASE + i }))

// ---- the stretching library ----
// The Stretching page lists only stretches: the catalogue's "stretching" exercises (open text,
// from the free exercise databases the catalogue is built on), by body part, searchable.

/** The body parts the stretches cover, in the catalogue's order. */
export function stretchParts(list) {
  const have = new Set((list || []).filter(e => e?.cat === 'stretching').map(e => e.bp).filter(Boolean))
  return [...have].sort()
}

/** The stretches in `list`, of one body part (or all) and matching `match` (a search test), by name. */
export function stretchesOf(list, { bp = '', match = null } = {}) {
  return (list || [])
    .filter(e => e?.cat === 'stretching' && (!bp || e.bp === bp) && (!match || match(e)))
    .sort((a, b) => String(a.n || a.name || '').localeCompare(String(b.n || b.name || '')))
}

// ---- the Strength and Cardio pages: their divisions ----
//   S.cardioTabs = { order: ['run', 'swim', …], hidden: ['row'] }   a plain setting, the chips' order.
//   S.strengthTabs = { order: ['gym', 'wod', 'hyrox'], hidden: [] }  the same for Strength.
const TABS_KEY = { cardio: 'cardioTabs', strength: 'strengthTabs' }

/** A section's divisions in the order you set, every one of them, with `hidden` for those you hid. */
export function tabsOf(S, section) {
  const c = isMap(S?.[TABS_KEY[section]]) ? S[TABS_KEY[section]] : {}
  const all = KINDS[section] || []
  const order = (Array.isArray(c.order) ? c.order : []).filter((k, i, a) => all.includes(k) && a.indexOf(k) === i)
  for (const k of all) if (!order.includes(k)) order.push(k)
  const hidden = new Set((Array.isArray(c.hidden) ? c.hidden : []).filter(k => all.includes(k)))
  return order.map(kind => ({ kind, hidden: hidden.has(kind) }))
}

/** The chips to show: the divisions you did not hide, in your order. */
export const kindsShown = (S, section) => tabsOf(S, section).filter(x => !x.hidden).map(x => x.kind)

/** The section's tabs setting with `kind` moved by `by` places (-1 up, 1 down) or shown/hidden. */
export function withTab(S, section, kind, { by = 0, hide } = {}) {
  const tabs = tabsOf(S, section)
  const i = tabs.findIndex(x => x.kind === kind)
  if (i < 0) return S?.[TABS_KEY[section]] || null
  if (by) { const j = Math.max(0, Math.min(tabs.length - 1, i + by)); const [x] = tabs.splice(i, 1); tabs.splice(j, 0, x) }
  if (hide !== undefined) tabs.find(x => x.kind === kind).hidden = !!hide
  return { order: tabs.map(x => x.kind), hidden: tabs.filter(x => x.hidden).map(x => x.kind) }
}

export const cardioTabsOf = S => tabsOf(S, 'cardio')
export const cardioKindsShown = S => kindsShown(S, 'cardio')
export const withCardioTab = (S, kind, o) => withTab(S, 'cardio', kind, o)

// The activity sports each modality shows (lib/activities.js): a walk is logged as 'hike'.
export const KIND_SPORTS = { run: ['run'], swim: ['swim'], ride: ['ride'], row: ['row'], walk: ['hike', 'walk'] }
/** The goal kind (lib/cardio-goals.js) a modality's weekly goal uses. */
export const KIND_GOAL = { run: 'run', swim: 'swim', ride: 'ride', row: 'row', walk: 'hike' }

// ---- the modalities that went (Weighty, December 2026) ----
// Elliptical, stairs & step and jump rope left the Cardio page; their logged sessions go too.
const GONE = ['elliptical', 'stairs', 'rope']
const GONE_TITLE = /el[ií]ptic|elliptical/i

/** Whether an activity is one of the gone modalities: a stairs or rope session, or an elliptical one. */
export const isGoneActivity = a => !!a && (a.sport === 'stairs' || a.sport === 'rope' || (a.sport === 'other' && GONE_TITLE.test(String(a.title || ''))))

/**
 * The cleanup for the modalities that went, on S (mutates it): their activities, plan items, the
 * routines' division and the cardio goals go, as stamped removals so another device follows.
 * Returns how many things it removed (0: nothing to do).
 */
export function trimGoneCardio(S, now = Date.now()) {
  let n = 0
  if (isMap(S.activities)) for (const [id, e] of Object.entries(S.activities)) {
    if (isMap(e) && e.d && isGoneActivity(e)) { S.activities = { ...S.activities, [id]: { _ts: now } }; n++ }
  }
  if (isMap(S.trainingPlan)) for (const [id, e] of Object.entries(S.trainingPlan)) {
    if (isMap(e) && GONE.includes(e.kind)) { S.trainingPlan = { ...S.trainingPlan, [id]: { _ts: now } }; n++ }
  }
  if (isMap(S.routineKinds)) for (const [id, e] of Object.entries(S.routineKinds)) {
    if (isMap(e) && GONE.includes(e.kind)) { S.routineKinds = { ...S.routineKinds, [id]: { kind: 'gym', _ts: now } }; n++ }
  }
  if (Array.isArray(S.cardioGoals) && S.cardioGoals.some(g => GONE.includes(g?.kind))) {
    S.cardioGoals = S.cardioGoals.filter(g => !GONE.includes(g?.kind)); n++
  }
  return n
}

export { sessionDay }

// Weighty: what the exercise picker lists in a routine of each kind. Stretching and mobility keep
// to their own two types; each cardio modality to its own movement (by the catalogue's English
// name); the strength kinds list everything.
const STRETCH_CATS = new Set(['stretching', 'mobility'])
const CARDIO_MATCH = {
  run: /\b(run|running|jog|jogging|sprint|sprinter|treadmill)\b/i,
  swim: /swim|aqua/i,
  ride: /bike|bicycle|cycl|spin/i,
  row: /rowing|rower|ergometer/i,
  walk: /walk|hik|stair/i,
}

/** A filter for the exercise picker in a routine of `kind`, or null for no filter. */
export function pickerFilterFor(kind) {
  if (sectionOfKind(kind) === 'stretch') return e => STRETCH_CATS.has(e?.cat)
  const re = CARDIO_MATCH[kind]
  if (!re) return null
  return e => e?.cat === 'cardio' && re.test(String(e.n || '')) && (kind === 'ride' || !/\bbike\b/i.test(String(e.n || '')))
}

