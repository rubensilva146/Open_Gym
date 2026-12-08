// The HIIT / WOD timer (docs/WEIGHTY_ROADMAP.md, idea 1): a clock on its own, no exercises, for a
// class, a WOD off the whiteboard or a Hyrox drill. Four modes:
//
//   emom     a new interval every `every` seconds, `count` of them
//   amrap    as many rounds as possible in `cap` seconds; rounds are counted by tapping +1
//   tabata   `work` on / `rest` off, `rounds` times (20 / 10 × 8 is the classic)
//   fortime  the clock counts up until you stop it, or until the time cap `cap`
//   intervals  running intervals: `warm` minutes easy, `work` fast / `rest` easy `rounds` times,
//              then `cool` minutes easy (phase 3, idea 24)
//   steps    a fixed list of steps [{ kind: 'warm' | 'work' | 'rest' | 'cool', sec }], for a ready-made
//            session (lib/cardio-plans.js, lib/wod-library.js); `title` and `sport` say what it is
//
// Every mode starts with PREP seconds to get ready. The run is a list of segments with fixed
// lengths, worked out from the config alone, so where the clock stands is a pure function of the
// time since start (less any pauses): a phone that was locked wakes up exactly where it should be.
// Pure: no React, no timers. The view is views/WodTimer.jsx.

export const WOD_MODES = ['emom', 'amrap', 'tabata', 'fortime', 'intervals']
export const STEP_KINDS = ['warm', 'work', 'rest', 'cool']
const STEPS_MAX = 80
export const PREP = 10
const LIMITS = {
  every: [10, 600, 60], count: [1, 99, 10], cap: [60, 7200, 720],
  work: [5, 600, 20], rest: [0, 600, 10], rounds: [1, 99, 8],
  iwork: [10, 1800, 60], irest: [0, 1800, 90], irounds: [1, 50, 6], warm: [0, 30, 5], cool: [0, 30, 5],
}
const clamp = (v, [lo, hi, def]) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def
}

/** A clean config for `mode`, with the defaults for anything missing or out of range. */
export function cleanWod(c = {}) {
  if (c.mode === 'steps') {
    const steps = (Array.isArray(c.steps) ? c.steps : [])
      .filter(x => x && STEP_KINDS.includes(x.kind) && Number(x.sec) >= 1)
      .map(x => ({ kind: x.kind, sec: Math.min(7200, Math.round(Number(x.sec))), ...(x.z >= 1 && x.z <= 5 ? { z: Math.round(x.z) } : {}) })).slice(0, STEPS_MAX)
    if (steps.length) return { mode: 'steps', steps, title: String(c.title || '').slice(0, 80), sport: String(c.sport || 'run').slice(0, 20), ...(c.plan ? { plan: String(c.plan).slice(0, 40) } : {}) }
  }
  const mode = WOD_MODES.includes(c.mode) ? c.mode : 'emom'
  if (mode === 'intervals') return { mode, warm: clamp(c.warm, LIMITS.warm), work: clamp(c.work, LIMITS.iwork), rest: clamp(c.rest, LIMITS.irest), rounds: clamp(c.rounds, LIMITS.irounds), cool: clamp(c.cool, LIMITS.cool) }
  if (mode === 'emom') return { mode, every: clamp(c.every, LIMITS.every), count: clamp(c.count, LIMITS.count) }
  if (mode === 'tabata') return { mode, work: clamp(c.work, LIMITS.work), rest: clamp(c.rest, LIMITS.rest), rounds: clamp(c.rounds, LIMITS.rounds) }
  return { mode, cap: clamp(c.cap, LIMITS.cap) }
}

/** The segments of a run: [{ kind: 'prep' | 'work' | 'rest', sec, round }] (round from 1, 0 for prep). */
export function segmentsOf(cfg) {
  const c = cleanWod(cfg)
  const out = [{ kind: 'prep', sec: PREP, round: 0 }]
  if (c.mode === 'steps') {
    let r = 0
    for (const x of c.steps) { if (x.kind === 'work') r++; out.push({ kind: x.kind, sec: x.sec, round: r, ...(x.z ? { z: x.z } : {}) }) }
    return out
  }
  if (c.mode === 'intervals') {
    if (c.warm) out.push({ kind: 'warm', sec: c.warm * 60, round: 0 })
    for (let r = 1; r <= c.rounds; r++) {
      out.push({ kind: 'work', sec: c.work, round: r })
      if (c.rest > 0 && r < c.rounds) out.push({ kind: 'rest', sec: c.rest, round: r })
    }
    if (c.cool) out.push({ kind: 'cool', sec: c.cool * 60, round: c.rounds })
    return out
  }
  if (c.mode === 'emom') for (let r = 1; r <= c.count; r++) out.push({ kind: 'work', sec: c.every, round: r })
  else if (c.mode === 'tabata') {
    for (let r = 1; r <= c.rounds; r++) {
      out.push({ kind: 'work', sec: c.work, round: r })
      if (c.rest > 0 && r < c.rounds) out.push({ kind: 'rest', sec: c.rest, round: r })
    }
  } else out.push({ kind: 'work', sec: c.cap, round: 1 })
  return out
}

/** The whole run in seconds, preparation included. */
export const totalOf = cfg => segmentsOf(cfg).reduce((n, s) => n + s.sec, 0)

/** The number of rounds the config has (EMOM intervals, Tabata rounds; 1 for the others). */
export function roundsOf(cfg) {
  const c = cleanWod(cfg)
  if (c.mode === 'steps') return c.steps.filter(x => x.kind === 'work').length
  return c.mode === 'emom' ? c.count : c.mode === 'tabata' || c.mode === 'intervals' ? c.rounds : 1
}

/**
 * Where the clock stands `ms` milliseconds into the run:
 * { i, kind, round, left, inSeg, elapsed, done }. `left` is the whole seconds still to go in the
 * segment (rounded up, so 0.2 s left shows 1), `elapsed` the seconds since the end of the
 * preparation (what a For Time clock shows), `done` once the run is over.
 */
export function stateAt(cfg, ms) {
  const segs = segmentsOf(cfg)
  const t = Math.max(0, Number(ms) || 0) / 1000
  let start = 0
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]
    if (t < start + s.sec) {
      const inSeg = t - start
      return { i, kind: s.kind, round: s.round, ...(s.z ? { z: s.z } : {}), left: Math.ceil(s.sec - inSeg), inSeg, elapsed: Math.max(0, t - PREP), done: false }
    }
    start += s.sec
  }
  const last = segs[segs.length - 1]
  return { i: segs.length, kind: 'done', round: last.round, left: 0, inSeg: 0, elapsed: Math.max(0, start - PREP), done: true }
}

/**
 * The beeps due between two moments of the run: 'count' for each of the last three seconds of a
 * segment, 'go' when work starts, 'rest' when a rest starts, 'end' when the run is over.
 * The view calls it on every tick with the last time it asked, so nothing is played twice and
 * nothing is skipped by a slow tick.
 */
export function cuesBetween(cfg, fromMs, toMs) {
  if (!(toMs > fromMs)) return []
  const segs = segmentsOf(cfg)
  const a = fromMs / 1000, b = toMs / 1000
  const out = []
  let start = 0
  for (let i = 0; i < segs.length; i++) {
    const end = start + segs[i].sec
    for (const k of [3, 2, 1]) { const at = end - k; if (at > start && at > a && at <= b) out.push('count') }
    if (end > a && end <= b) {
      const next = segs[i + 1]
      out.push(!next ? 'end' : next.kind === 'work' ? 'go' : 'rest')
    }
    start = end
  }
  return out
}

/** 75 → "1:15", 3725 → "1:02:05". */
export function clockText(sec) {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  const pad = n => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`
}

/** Minutes a config takes, preparation left out, rounded up: what a finished session logs. */
export const minutesOf = cfg => Math.max(1, Math.ceil((totalOf(cfg) - PREP) / 60))
