// Cardio plans (docs/WEIGHTY_ROADMAP.md, phase 3, idea 4): from nothing to 5 km, from 5 km to 10 km,
// from 10 km to a half marathon. Three sessions a week; each session is a list of timed steps the
// timer (lib/wod-timer.js `steps` mode) plays, so nothing has to be measured on the road.
//
//   S.cardioPlan = { id, start: 'YYYY-MM-DD', done: { '<week>-<session>': 'YYYY-MM-DD' } }   a plain setting
//
// Pure: no React, no store.

// Each step carries a heart-rate zone (z, 1 to 5), the five zones a Garmin watch trains by, as
// a share of the maximum heart rate: 1 recovery, 2 base (easy, aerobic), 3 tempo, 4 threshold,
// 5 VO2 max. With S.maxHr set the app shows each zone's beats per minute (zoneBpm).
const m = n => Math.round(n * 60)
const warm = (min = 5) => ({ kind: 'warm', sec: m(min), z: 1 })
const cool = (min = 5) => ({ kind: 'cool', sec: m(min), z: 1 })
const run = (min, z = 2) => ({ kind: 'work', sec: m(min), z })
const easy = (min, z = 1) => ({ kind: 'rest', sec: m(min), z })
const repeat = (n, ...steps) => {
  const out = Array.from({ length: n }, () => steps).flat()
  while (out.length && out[out.length - 1].kind === 'rest') out.pop()   // no walk before the cool-down
  return out
}
const session = (title, steps) => ({ title, steps: [warm(), ...steps, cool()] })

/** Run and walk, the first nine weeks: from a minute of running to thirty without stopping. */
function zeroTo5k() {
  const w = [
    () => session('Run and walk', repeat(8, run(1), easy(1.5))),
    () => session('Run and walk', repeat(6, run(1.5), easy(2))),
    () => session('Run and walk', repeat(2, run(1.5), easy(1.5), run(3), easy(3))),
    () => session('Run and walk', [run(3), easy(1.5), run(5), easy(2.5), run(3), easy(1.5), run(5)]),
    [
      session('Run and walk', repeat(3, run(5), easy(3))),
      session('Run and walk', [run(8), easy(5), run(8)]),
      session('Long run', [run(20)]),
    ],
    [
      session('Run and walk', [run(5), easy(3), run(8), easy(3), run(5)]),
      session('Run and walk', [run(10), easy(3), run(10)]),
      session('Long run', [run(25)]),
    ],
    () => session('Easy run', [run(25)]),
    () => session('Easy run', [run(28)]),
    () => session('Easy run', [run(30)]),
  ]
  return w.map(x => (typeof x === 'function' ? [x(), x(), x()] : x))
}

/** Eight weeks from 5 km to 10 km: an easy run, intervals, and a long run that grows. */
function fiveTo10k() {
  return Array.from({ length: 8 }, (_, w) => {
    const last = w === 7
    return [
      session('Easy run', [run(25 + 3 * w)]),
      session('Intervals', repeat(4 + Math.floor(w / 2), run(3, 4), easy(2))),
      session(last ? 'Race: 10 km' : 'Long run', [run(last ? 60 : 35 + 5 * w, last ? 4 : 2)]),
    ]
  })
}

/** Ten weeks from 10 km to a half marathon: easy, tempo, long. */
function tenToHalf() {
  return Array.from({ length: 10 }, (_, w) => {
    const last = w === 9
    return [
      session('Easy run', [run(35 + 2 * w)]),
      session('Tempo run', [run(Math.min(35, 15 + 2 * w), 3)]),
      session(last ? 'Race: half marathon' : 'Long run', [run(last ? 130 : w === 8 ? 60 : 60 + 8 * w, last ? 3 : 2)]),
    ]
  })
}

/** Six weeks of base: almost all of it in zone 2, the easy running a Garmin calls Base. */
function aerobicBase() {
  return Array.from({ length: 6 }, (_, w) => {
    const easier = w === 3   // a lighter week in the middle
    return [
      session('Base run', [run(easier ? 30 : 30 + 4 * w)]),
      session('Recovery run', [run(easier ? 20 : 20 + 2 * w, 1)]),
      session('Base run with strides', [run(easier ? 25 : 25 + 3 * w), ...repeat(easier ? 4 : 6, run(0.25, 5), easy(1))]),
      session('Long run', [run(easier ? 45 : 45 + 7 * w)]),
    ]
  })
}

/** Six weeks for a higher VO2 max: zone 5 intervals, a threshold session and a long run in zone 2. */
function vo2max() {
  return Array.from({ length: 6 }, (_, w) => {
    const easier = w === 3
    return [
      session('VO2 max intervals', repeat(easier ? 3 : 4 + Math.floor(w / 2), run(w < 3 ? 3 : 4, 5), easy(3))),
      session('Base run', [run(30 + 2 * w)]),
      session('Threshold intervals', repeat(easier ? 2 : 3, run(w < 3 ? 8 : 10, 4), easy(2))),
      session('Long run', [run(easier ? 50 : 50 + 6 * w)]),
    ]
  })
}

/** Six weeks to a faster 5 km: short fast repeats, tempo and easy running. */
function faster5k() {
  return Array.from({ length: 6 }, (_, w) => {
    const last = w === 5
    return [
      session('Anaerobic repeats', repeat(8 + Math.min(4, w), run(0.5, 5), easy(1.5))),
      session('Tempo run', [run(last ? 15 : 20 + 2 * w, 3)]),
      session(last ? 'Race: 5 km' : 'Threshold intervals', last ? [run(25, 4)] : repeat(4 + Math.floor(w / 2), run(4, 4), easy(2))),
    ]
  })
}

/** Sixteen weeks from a half marathon to a marathon: base, threshold, a long run up to three hours, a taper. */
function halfToMarathon() {
  return Array.from({ length: 16 }, (_, w) => {
    const last = w === 15
    const taper = w >= 13
    const easier = w % 4 === 3 && !taper
    const long = last ? 240 : taper ? (w === 13 ? 120 : 75) : easier ? 90 : Math.min(180, 80 + 8 * w)
    return [
      session('Base run', [run(taper ? 35 : 40 + 2 * Math.min(w, 10))]),
      session('Threshold intervals', repeat(taper ? 2 : easier ? 2 : 3 + Math.floor(w / 5), run(10, 4), easy(2))),
      session('Recovery run', [run(30, 1)]),
      session(last ? 'Race: marathon' : 'Long run', [run(long, last ? 3 : 2)]),
    ]
  })
}

// Running: the original plans. Each plan says its modality (`kind`, lib/training-menu.js KINDS).
const RUN_PLANS = [
  { id: 'c5k', name: 'From zero to 5 km', desc: 'Nine weeks of running and walking, three times a week, until you run 30 minutes.', weeks: zeroTo5k() },
  { id: 'c10k', name: 'From 5 km to 10 km', desc: 'Eight weeks: an easy run, intervals and a long run each week.', weeks: fiveTo10k() },
  { id: 'chalf', name: 'From 10 km to a half marathon', desc: 'Ten weeks: easy, tempo and a long run that grows to two hours.', weeks: tenToHalf() },
  // Weighty: plans by heart-rate zone, the way a Garmin coaches.
  { id: 'base', name: 'Aerobic base (zone 2)', desc: 'Six weeks of mostly easy running in zone 2, four times a week. Builds the engine for everything else.', weeks: aerobicBase(), zones: true },
  { id: 'vo2', name: 'Raise your VO2 max', desc: 'Six weeks: zone 5 intervals, threshold work in zone 4 and a long run in zone 2.', weeks: vo2max(), zones: true },
  { id: 'f5k', name: 'A faster 5 km', desc: 'Six weeks of short fast repeats, tempo and threshold, ending with a 5 km race.', weeks: faster5k(), zones: true },
  { id: 'cmar', name: 'From a half marathon to a marathon', desc: 'Sixteen weeks: base, threshold, a long run up to three hours and a two-week taper.', weeks: halfToMarathon(), zones: true },
]


/* Weighty: the other modalities (swimming, cycling, rowing, walking) get plans by heart-rate
   zone in three levels, three sessions a week: a base session in zone 2, intervals (zone 3 for a
   beginner, 4 intermediate, 5 advanced) and a long session in zone 2. Four, six or eight weeks;
   the sessions grow about a tenth a week, with a lighter week every fourth. Minutes per level for
   the base session, the long one a little over one and a half of it. */
const KIND_BASE = { swim: [20, 30, 40], ride: [40, 55, 70], row: [20, 30, 40], walk: [30, 45, 60] }
export const LEVELS = [
  { level: 1, name: 'Beginner', weeks: 4, z: 3, title: 'Tempo intervals', work: 3, rest: 2, reps: [3, 5] },
  { level: 2, name: 'Intermediate', weeks: 6, z: 4, title: 'Threshold intervals', work: 5, rest: 2, reps: [3, 5] },
  { level: 3, name: 'Advanced', weeks: 8, z: 5, title: 'VO2 max intervals', work: 3, rest: 3, reps: [4, 7] },
]
export const LEVEL_DESC = {
  1: 'Four weeks, three sessions a week: mostly zone 2, a little tempo in zone 3.',
  2: 'Six weeks, three sessions a week: zone 2 base, threshold intervals in zone 4 and a long session.',
  3: 'Eight weeks, three sessions a week: zone 2 base, VO2 max intervals in zone 5 and a long session.',
}
function kindPlan(kind, L) {
  const base = KIND_BASE[kind][L.level - 1]
  return Array.from({ length: L.weeks }, (_, w) => {
    const easier = w % 4 === 3
    const grow = easier ? 0.85 : 1 + 0.1 * (w - Math.floor(w / 4))
    const reps = Math.min(L.reps[1], L.reps[0] + Math.floor(w / 2)) - (easier ? 1 : 0)
    return [
      session('Base session', [run(Math.round(base * grow))]),
      session(L.title, repeat(reps, run(L.work, L.z), easy(L.rest))),
      session('Long session', [run(Math.round(base * 1.6 * grow))]),
    ]
  })
}
export const KIND_PLANS = Object.keys(KIND_BASE).flatMap(kind => LEVELS.map(L => ({
  id: kind + '-' + L.level, kind, level: L.level, name: L.name, desc: LEVEL_DESC[L.level], weeks: kindPlan(kind, L), zones: true,
})))
export const CARDIO_PLANS = RUN_PLANS.map(p => ({ ...p, kind: 'run' }))
const ALL_PLANS = [...CARDIO_PLANS, ...KIND_PLANS]
/** The plans of one modality, the running ones in their order, the others by level. */
export const plansOfKind = kind => ALL_PLANS.filter(p => p.kind === kind)

// The five heart-rate zones as a share of the maximum (the Garmin default) and what each is for.
export const ZONES = [null, [50, 60], [60, 70], [70, 80], [80, 90], [90, 100]]
export const ZONE_NAME = [null, 'Recovery', 'Base', 'Tempo', 'Threshold', 'VO2 max']
export const MAX_HR_MIN = 120
export const MAX_HR_MAX = 230

/** The maximum heart rate set in the plans sheet, or null. */
export const maxHrOf = S => { const v = Math.round(Number(S?.maxHr)); return v >= MAX_HR_MIN && v <= MAX_HR_MAX ? v : null }

/** A zone's beats per minute at that maximum: [low, high], or null without one. */
export function zoneBpm(z, maxHr) {
  if (!ZONES[z] || !maxHr) return null
  const [a, b] = ZONES[z]
  return [Math.round(maxHr * a / 100), Math.round(maxHr * b / 100)]
}

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/
export const planById = id => ALL_PLANS.find(p => p.id === id) || null
export const sessionKey = (week, n) => week + '-' + n

/*  S.cardioPlans = { run: { id, start, done }, swim: {…}, … }   one plan per modality, a plain setting.
    S.cardioPlan was the one running plan before; it still reads as the running one. */
const rawPlan = (S, kind) => {
  const all = isMap(S?.cardioPlans) ? S.cardioPlans : null
  if (all && Object.hasOwn(all, kind)) return isMap(all[kind]) ? all[kind] : null
  return kind === 'run' && isMap(S?.cardioPlan) ? S.cardioPlan : null
}

/** The plan you follow in a modality, read back: { plan, start, done } or null. */
export function cardioPlanOf(S, kind = 'run') {
  const c = rawPlan(S, kind)
  const plan = c && planById(c.id)
  if (!plan || plan.kind !== kind) return null
  const done = {}
  if (isMap(c.done)) for (const [k, v] of Object.entries(c.done)) if (/^\d+-\d+$/.test(k) && ISO.test(String(v))) done[k] = v
  return { plan, start: ISO.test(String(c.start)) ? c.start : null, done }
}

/** Writes the plan of `kind` into S (mutates it): a stored value, or null to stop it. */
export function setCardioPlan(S, kind, value) {
  S.cardioPlans = { ...(isMap(S.cardioPlans) ? S.cardioPlans : {}), [kind]: value || null }
  if (kind === 'run') S.cardioPlan = value || null
  return S
}

/** Starts plan `id` today (or on `start`) in its modality, from its first session. */
export function startPlan(S, id, start) {
  const plan = planById(id)
  if (plan) setCardioPlan(S, plan.kind, { id: plan.id, start, done: {} })
  return S
}

/** Ticks session `key` of the plan of `kind` off on `d`, or takes that back (`d` null). */
export function markSession(S, kind, key, d) {
  const c = rawPlan(S, kind)
  if (!c) return S
  const done = { ...(isMap(c.done) ? c.done : {}) }
  if (d) done[key] = d
  else delete done[key]
  return setCardioPlan(S, kind, { ...c, done })
}

/** The plan's sessions in order: [{ week, n, key, title, steps, min }] (week and n from 1). */
export function sessionsOf(plan) {
  return plan.weeks.flatMap((wk, w) => wk.map((s, i) => ({
    week: w + 1, n: i + 1, key: sessionKey(w + 1, i + 1), title: s.title, steps: s.steps,
    min: Math.round(s.steps.reduce((a, x) => a + x.sec, 0) / 60),
  })))
}

/** Where you are: { next (a session, or null once finished), done, total }. */
export function planProgress(S, kind = 'run') {
  const c = cardioPlanOf(S, kind)
  if (!c) return null
  const all = sessionsOf(c.plan)
  const done = all.filter(s => c.done[s.key]).length
  return { plan: c.plan, start: c.start, next: all.find(s => !c.done[s.key]) || null, done, total: all.length, sessions: all, doneMap: c.done }
}

/** The timer config (lib/wod-timer.js) for one session. */
export const sessionTimer = (plan, s) => ({ mode: 'steps', steps: s.steps, title: s.title, sport: SPORT_OF[plan.kind] || 'run', plan: plan.id + ':' + s.key })
const SPORT_OF = { run: 'run', swim: 'swim', ride: 'ride', row: 'row', walk: 'hike' }

/** S.cardioPlan with session `key` ticked off on `d`. */
export function withSessionDone(cur, key, d) {
  const c = isMap(cur) ? cur : {}
  return { ...c, done: { ...(isMap(c.done) ? c.done : {}), [key]: d } }
}

// The days of the week a session falls on, from the plan's start: three a week on days 0, 2 and 4,
// four on 0, 1, 3 and 5.
const OFFSETS = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 5] }
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }

/** The day a session is planned on: the plan's start, its week and its place in the week. */
export function sessionDay(plan, start, s) {
  if (!start) return null
  const per = plan.weeks[s.week - 1]?.length || 3
  const off = (OFFSETS[per] || OFFSETS[3])[s.n - 1] ?? (s.n - 1) * 2
  return addDays(start, (s.week - 1) * 7 + off)
}

/**
 * The plan sessions to show on `iso`, for every modality with a plan: [{ kind, plan, session, day }].
 * Today it is the next session not yet done once its day has come (a missed one waits for you);
 * on another day, the sessions planned for it and not yet done. A day before the plan has none.
 */
export function planSessionsOn(S, iso, today, kinds) {
  const out = []
  for (const kind of kinds) {
    const pr = planProgress(S, kind)
    if (!pr || !pr.start) continue
    if (iso === today) {
      const day = pr.next && sessionDay(pr.plan, pr.start, pr.next)
      if (day && day <= today) out.push({ kind, plan: pr.plan, session: pr.next, day })
      for (const s of pr.sessions) if (pr.doneMap[s.key] === iso) out.push({ kind, plan: pr.plan, session: s, day: iso, done: true })
      continue
    }
    for (const s of pr.sessions) {
      const day = sessionDay(pr.plan, pr.start, s)
      if (pr.doneMap[s.key] === iso) out.push({ kind, plan: pr.plan, session: s, day: iso, done: true })
      else if (iso > today && day === iso && !pr.doneMap[s.key]) out.push({ kind, plan: pr.plan, session: s, day })
    }
  }
  return out
}

/** "1:30" for 90 seconds; whole minutes as "5:00". */
export const stepText = sec => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
