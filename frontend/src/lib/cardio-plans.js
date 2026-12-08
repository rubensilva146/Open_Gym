// Cardio plans (docs/WEIGHTY_ROADMAP.md, phase 3, idea 4): from nothing to 5 km, from 5 km to 10 km,
// from 10 km to a half marathon. Three sessions a week; each session is a list of timed steps the
// timer (lib/wod-timer.js `steps` mode) plays, so nothing has to be measured on the road.
//
//   S.cardioPlan = { id, start: 'YYYY-MM-DD', done: { '<week>-<session>': 'YYYY-MM-DD' } }   a plain setting
//
// Pure: no React, no store.

const m = n => Math.round(n * 60)
const warm = (min = 5) => ({ kind: 'warm', sec: m(min) })
const cool = (min = 5) => ({ kind: 'cool', sec: m(min) })
const run = min => ({ kind: 'work', sec: m(min) })
const easy = min => ({ kind: 'rest', sec: m(min) })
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
      session('Intervals', repeat(4 + Math.floor(w / 2), run(3), easy(2))),
      session(last ? 'Race: 10 km' : 'Long run', [run(last ? 60 : 35 + 5 * w)]),
    ]
  })
}

/** Ten weeks from 10 km to a half marathon: easy, tempo, long. */
function tenToHalf() {
  return Array.from({ length: 10 }, (_, w) => {
    const last = w === 9
    return [
      session('Easy run', [run(35 + 2 * w)]),
      session('Tempo run', [run(Math.min(35, 15 + 2 * w))]),
      session(last ? 'Race: half marathon' : 'Long run', [run(last ? 130 : w === 8 ? 60 : 60 + 8 * w)]),
    ]
  })
}

export const CARDIO_PLANS = [
  { id: 'c5k', name: 'From zero to 5 km', desc: 'Nine weeks of running and walking, three times a week, until you run 30 minutes.', weeks: zeroTo5k() },
  { id: 'c10k', name: 'From 5 km to 10 km', desc: 'Eight weeks: an easy run, intervals and a long run each week.', weeks: fiveTo10k() },
  { id: 'chalf', name: 'From 10 km to a half marathon', desc: 'Ten weeks: easy, tempo and a long run that grows to two hours.', weeks: tenToHalf() },
]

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
