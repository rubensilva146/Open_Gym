// Progress, phase 4 of docs/WEIGHTY_ROADMAP.md: where your strength is going, read off the
// sessions you logged.
//
//   45  record prediction    the trend of a lift's estimated 1RM over the last weeks, and when it
//                            reaches the next round number at that pace
//   85  tonnage              weight × reps lifted, week by week
//   86  body weight × force  each main lift as a multiple of your body weight, now and then
//   84  strength timeline    the days a lift first passed a round number
//   14  goals with a date    a lift, a weight and a day; on track or behind at the current pace
//         S.liftGoals = { '<id>': { ex, w, by: 'YYYY-MM-DD', _ts } }   a stamped map
//   39  milestones           quiet achievements: no pop-up, only a list that fills in
//
// Pure: no React, no store.
import { e1rmSeries } from './onerm.js'
import { sessionVolume, workoutDay } from './history.js'
import { bodyweightAt } from './bodyweight.js'
import { isCardio } from './exercises.js'
import { activitiesOf } from './activities.js'

const DAY = 86400e3
const WEEK = 7 * DAY
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/
const r1 = v => Math.round(v * 10) / 10
const isoOfMs = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
const msOf = iso => new Date(iso + 'T12:00:00').getTime()

/** The lifts with the most sessions behind an estimate, most first: [exercise id]. */
export function mainLifts(S, n = 5) {
  const count = new Map()
  for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
    const seen = new Set()
    for (const e of Array.isArray(w?.entries) ? w.entries : []) {
      if (!e || typeof e.id !== 'string' || seen.has(e.id) || isCardio(e.id)) continue
      seen.add(e.id)
      count.set(e.id, (count.get(e.id) || 0) + 1)
    }
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
    .filter(id => e1rmSeries(S, id).length >= 2).slice(0, n)
}

// ---------- 45: trend and prediction ----------

/**
 * The trend of a series over the last `days` before `now`: { perWeek, current } (kg a week, and
 * the line's value now), or null with fewer than 3 points or under two weeks between them.
 * A straight line through the points (least squares), so no one day flips it.
 */
export function trendOf(series, now = Date.now(), days = 56) {
  const pts = (series || []).filter(p => p.t > now - days * DAY && p.t <= now)
  if (pts.length < 3 || pts[pts.length - 1].t - pts[0].t < 14 * DAY) return null
  const n = pts.length
  const mx = pts.reduce((a, p) => a + p.t, 0) / n, my = pts.reduce((a, p) => a + p.y, 0) / n
  let sxy = 0, sxx = 0
  for (const p of pts) { sxy += (p.t - mx) * (p.y - my); sxx += (p.t - mx) ** 2 }
  if (!sxx) return null
  const slope = sxy / sxx
  return { perWeek: r1(slope * WEEK), current: r1(my + slope * (now - mx)) }
}

/** The next round number above `best`: a multiple of 5 (kg) or 10 (lb). */
export const nextTarget = (best, unit = 'kg') => { const step = unit === 'lb' ? 10 : 5; return (Math.floor(best / step) + 1) * step }

/**
 * When `target` is reached at the current pace: { weeks, d } or null when the lift is not going up.
 * Counted from the best so far, so a good day already banked is not asked for again.
 */
export function predict(series, target, now = Date.now()) {
  const tr = trendOf(series, now)
  const best = Math.max(0, ...(series || []).map(p => p.y))
  if (best >= target) return { weeks: 0, d: isoOfMs(now) }
  if (!tr || tr.perWeek <= 0) return null
  const weeks = (target - Math.max(best, tr.current)) / tr.perWeek
  if (weeks > 104) return null
  return { weeks: r1(Math.max(0, weeks)), d: isoOfMs(now + Math.max(0, weeks) * WEEK) }
}

// ---------- 85: tonnage ----------

/** Monday of the week `iso` falls in. */
export function weekStart(iso) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return isoOfMs(d.getTime())
}

/** Volume lifted per week, oldest first, the last `weeks` weeks to `today`: [{ ws, v }]. */
export function weeklyTonnage(S, { weeks = 12, today = isoOfMs(Date.now()) } = {}) {
  const last = weekStart(today)
  const out = Array.from({ length: weeks }, (_, i) => ({ ws: isoOfMs(msOf(last) - (weeks - 1 - i) * WEEK), v: 0 }))
  const at = new Map(out.map((w, i) => [w.ws, i]))
  for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
    const d = workoutDay(w)
    if (!d) continue
    const i = at.get(weekStart(d))
    if (i != null) out[i].v += sessionVolume(w, S)
  }
  for (const w of out) w.v = Math.round(w.v)
  return out
}

/** This month's and last month's volume: { now, before }. */
export function monthTonnage(S, today = isoOfMs(Date.now())) {
  const m = today.slice(0, 7)
  const dt = new Date(today + 'T12:00:00'); dt.setDate(1); dt.setMonth(dt.getMonth() - 1)
  const prev = isoOfMs(dt.getTime()).slice(0, 7)
  let now = 0, before = 0
  for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
    const d = workoutDay(w)
    if (!d) continue
    if (d.startsWith(m)) now += sessionVolume(w, S)
    else if (d.startsWith(prev)) before += sessionVolume(w, S)
  }
  return { now: Math.round(now), before: Math.round(before) }
}

// ---------- 86: body weight × strength ----------

/** A point's body weight: the one checked in with the session, else the nearest weigh-in. */
const bwAt = (S, p) => (p.bw > 0 ? p.bw : bodyweightAt(S?.bodyweight, p.t, 60))

/**
 * A lift as a multiple of body weight: { now, before } (before = ~3 months ago, or null), each
 * the best estimate up to then over the body weight of that day. Null without a weigh-in.
 */
export function relativeStrength(S, series, now = Date.now()) {
  const ratioUpTo = until => {
    let best = null
    for (const p of series || []) if (p.t <= until && (!best || p.y > best.y)) best = p
    const bw = best && bwAt(S, best)
    return best && bw > 0 ? Math.round(best.y / bw * 100) / 100 : null
  }
  const nowR = ratioUpTo(now)
  if (nowR == null) return null
  const first = (series || [])[0]
  const before = first && first.t < now - 90 * DAY ? ratioUpTo(now - 90 * DAY) : null
  return { now: nowR, before }
}

// ---------- 84: strength timeline ----------

/**
 * The days each lift first passed a round number (every 10 kg, or 20 lb), and its first session:
 * [{ d, ex, w, first? }], newest first.
 */
export function strengthTimeline(S, ids, unit = 'kg', limit = 40) {
  const step = unit === 'lb' ? 20 : 10
  const out = []
  for (const ex of ids || []) {
    const series = e1rmSeries(S, ex)
    if (!series.length) continue
    out.push({ d: series[0].d, ex, w: r1(series[0].y), first: true, t: series[0].t })
    let mark = Math.floor(series[0].y / step) * step
    for (const p of series) {
      const reached = Math.floor(p.y / step) * step
      if (reached > mark) { out.push({ d: p.d, ex, w: reached, t: p.t }); mark = reached }
    }
  }
  return out.sort((a, b) => b.t - a.t).slice(0, limit)
}

// ---------- 14: goals with a date ----------

/** Every lift goal: [{ id, ex, w, by }], soonest first. */
export function liftGoalsOf(S) {
  const map = isMap(S?.liftGoals) ? S.liftGoals : {}
  const out = []
  for (const [id, g] of Object.entries(map)) {
    if (!isMap(g) || typeof g.ex !== 'string' || !(Number(g.w) > 0) || !ISO.test(String(g.by || ''))) continue
    out.push({ id, ex: g.ex, w: r1(Number(g.w)), by: g.by })
  }
  return out.sort((a, b) => (a.by < b.by ? -1 : a.by > b.by ? 1 : 0))
}

/**
 * How a goal stands: { best, pct (0..1), daysLeft, needPerWeek, perWeek, state } where state is
 * 'done', 'ontrack', 'behind', 'late' (the day passed) or 'nodata'.
 */
export function goalStatus(S, goal, now = Date.now()) {
  const series = e1rmSeries(S, goal.ex)
  const best = series.length ? r1(Math.max(...series.map(p => p.y))) : 0
  const daysLeft = Math.ceil((msOf(goal.by) - now) / DAY)
  const tr = trendOf(series, now)
  const out = { best, pct: Math.min(1, best / goal.w), daysLeft, perWeek: tr ? tr.perWeek : null, needPerWeek: null }
  if (best >= goal.w) return { ...out, state: 'done' }
  if (daysLeft < 0) return { ...out, state: 'late' }
  out.needPerWeek = r1((goal.w - best) / Math.max(1, daysLeft / 7))
  if (!series.length) return { ...out, state: 'nodata' }
  return { ...out, state: tr && tr.perWeek >= out.needPerWeek ? 'ontrack' : 'behind' }
}

// ---------- 39: milestones ----------

export const LIFT_IDS = { bench: ['0025'], squat: ['0043', '3593'], deadlift: ['0032'] }
const BW_GOALS = [['bench', 1], ['squat', 1.5], ['deadlift', 2]]

/**
 * Quiet achievements, in a fixed order: [{ id, kind, n, done, d? }].
 *   kind 'workouts' n workouts logged · 'tonnage' n lifted in all · 'bw' a lift at n × body weight
 *   (`lift` names it) · 'km' n km of cardio
 */
export function milestones(S) {
  const out = []
  const ws = (Array.isArray(S?.workouts) ? S.workouts : []).map(w => ({ w, d: workoutDay(w) })).filter(x => x.d).sort((a, b) => (a.d < b.d ? -1 : 1))
  for (const n of [1, 10, 50, 100, 250, 500, 1000]) out.push({ id: 'w' + n, kind: 'workouts', n, done: ws.length >= n, ...(ws.length >= n ? { d: ws[n - 1].d } : {}) })
  let sum = 0
  const tonnageAt = new Map()
  for (const { w, d } of ws) {
    sum += sessionVolume(w, S)
    for (const n of [10000, 100000, 1000000]) if (sum >= n && !tonnageAt.has(n)) tonnageAt.set(n, d)
  }
  for (const n of [10000, 100000, 1000000]) out.push({ id: 't' + n, kind: 'tonnage', n, done: tonnageAt.has(n), ...(tonnageAt.has(n) ? { d: tonnageAt.get(n) } : {}) })
  for (const [lift, n] of BW_GOALS) {
    let d = null
    for (const ex of LIFT_IDS[lift]) for (const p of e1rmSeries(S, ex)) {
      const bw = bwAt(S, p)
      if (bw > 0 && p.y >= bw * n && (!d || p.d < d)) { d = p.d; break }
    }
    out.push({ id: 'bw' + lift, kind: 'bw', lift, n, done: !!d, ...(d ? { d } : {}) })
  }
  const acts = activitiesOf(S).filter(a => a.km > 0).sort((a, b) => (a.d < b.d ? -1 : 1))
  let km = 0
  const kmAt = new Map()
  for (const a of acts) { km += a.km; for (const n of [100, 500, 1000]) if (km >= n && !kmAt.has(n)) kmAt.set(n, a.d) }
  for (const n of [100, 500, 1000]) out.push({ id: 'km' + n, kind: 'km', n, done: kmAt.has(n), ...(kmAt.has(n) ? { d: kmAt.get(n) } : {}) })
  return out
}
