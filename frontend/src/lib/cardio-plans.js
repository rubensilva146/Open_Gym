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

export const CARDIO_PLANS = [
  { id: 'c5k', name: 'From zero to 5 km', desc: 'Nine weeks of running and walking, three times a week, until you run 30 minutes.', weeks: zeroTo5k() },
  { id: 'c10k', name: 'From 5 km to 10 km', desc: 'Eight weeks: an easy run, intervals and a long run each week.', weeks: fiveTo10k() },
  { id: 'chalf', name: 'From 10 km to a half marathon', desc: 'Ten weeks: easy, tempo and a long run that grows to two hours.', weeks: tenToHalf() },
  // Weighty: plans by heart-rate zone, the way a Garmin coaches.
  { id: 'base', name: 'Aerobic base (zone 2)', desc: 'Six weeks of mostly easy running in zone 2, four times a week. Builds the engine for everything else.', weeks: aerobicBase(), zones: true },
  { id: 'vo2', name: 'Raise your VO2 max', desc: 'Six weeks: zone 5 intervals, threshold work in zone 4 and a long run in zone 2.', weeks: vo2max(), zones: true },
  { id: 'f5k', name: 'A faster 5 km', desc: 'Six weeks of short fast repeats, tempo and threshold, ending with a 5 km race.', weeks: faster5k(), zones: true },
  { id: 'cmar', name: 'From a half marathon to a marathon', desc: 'Sixteen weeks: base, threshold, a long run up to three hours and a two-week taper.', weeks: halfToMarathon(), zones: true },
]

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
export const planById = id => CARDIO_PLANS.find(p => p.id === id) || null
export const sessionKey = (week, n) => week + '-' + n

/** The plan you follow, read back: { plan, start, done } or null. */
export function cardioPlanOf(S) {
  const c = isMap(S?.cardioPlan) ? S.cardioPlan : null
  const plan = c && planById(c.id)
  if (!plan) return null
  const done = {}
  if (isMap(c.done)) for (const [k, v] of Object.entries(c.done)) if (/^\d+-\d+$/.test(k) && ISO.test(String(v))) done[k] = v
  return { plan, start: ISO.test(String(c.start)) ? c.start : null, done }
}

/** The plan's sessions in order: [{ week, n, key, title, steps, min }] (week and n from 1). */
export function sessionsOf(plan) {
  return plan.weeks.flatMap((wk, w) => wk.map((s, i) => ({
    week: w + 1, n: i + 1, key: sessionKey(w + 1, i + 1), title: s.title, steps: s.steps,
    min: Math.round(s.steps.reduce((a, x) => a + x.sec, 0) / 60),
  })))
}

/** Where you are: { next (a session, or null once finished), done, total }. */
export function planProgress(S) {
  const c = cardioPlanOf(S)
  if (!c) return null
  const all = sessionsOf(c.plan)
  const done = all.filter(s => c.done[s.key]).length
  return { plan: c.plan, next: all.find(s => !c.done[s.key]) || null, done, total: all.length }
}

/** The timer config (lib/wod-timer.js) for one session. */
export const sessionTimer = (plan, s) => ({ mode: 'steps', steps: s.steps, title: s.title, sport: 'run', plan: plan.id + ':' + s.key })

/** S.cardioPlan with session `key` ticked off on `d`. */
export function withSessionDone(cur, key, d) {
  const c = isMap(cur) ? cur : {}
  return { ...c, done: { ...(isMap(c.done) ? c.done : {}), [key]: d } }
}

/** "1:30" for 90 seconds; whole minutes as "5:00". */
export const stepText = sec => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
