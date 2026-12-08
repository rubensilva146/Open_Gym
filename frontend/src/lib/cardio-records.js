// Cardio records (docs/WEIGHTY_ROADMAP.md, phase 3, idea 26): the longest, the farthest and the
// fastest of each sport, from the activities (lib/activities.js), and the best times over the
// classic running distances, estimated from the fastest run at least that long.
//
// Pure: no React, no store.
import { activitiesOf } from './activities.js'
import { bestOf } from './hyrox.js'

/** How a sport's speed reads best: minutes per km, per 100 m, per 500 m, or km/h. */
export const PACE_UNIT = { run: 'km', hike: 'km', swim: '100m', row: '500m', ride: 'kmh' }
export const RUN_DISTANCES = [{ km: 5, label: '5 km' }, { km: 10, label: '10 km' }, { km: 21.0975, label: 'Half marathon' }, { km: 42.195, label: 'Marathon' }]

/** Seconds per km of an activity, or null without a usable distance. */
export const paceOf = a => (a?.km >= 0.1 && a.min > 0 ? (a.min * 60) / a.km : null)

/**
 * Per sport, in the order of the most sessions: { sport, count, longest: activity, farthest: activity|null,
 * fastest: activity|null (≥ 1 km, 100 m for a swim), pace: sec per km of the fastest }.
 */
export function cardioRecords(S) {
  const by = new Map()
  for (const a of activitiesOf(S)) {
    const r = by.get(a.sport) || { sport: a.sport, count: 0, longest: null, farthest: null, fastest: null, pace: null }
    r.count++
    if (!r.longest || a.min > r.longest.min) r.longest = a
    if (a.km && (!r.farthest || a.km > r.farthest.km)) r.farthest = a
    const p = paceOf(a)
    const minKm = a.sport === 'swim' ? 0.1 : 1
    if (p && a.km >= minKm && PACE_UNIT[a.sport] && (r.pace == null || p < r.pace)) { r.pace = p; r.fastest = a }
    by.set(a.sport, r)
  }
  return [...by.values()].sort((a, b) => b.count - a.count)
}

/** Best estimated times over the running distances: [{ km, label, sec, from: activity }], only those reached. */
export function runBests(S) {
  const runs = activitiesOf(S).filter(a => a.sport === 'run' && paceOf(a))
  const out = []
  for (const dist of RUN_DISTANCES) {
    let best = null
    for (const a of runs) if (a.km >= dist.km * 0.98 && (!best || paceOf(a) < paceOf(best))) best = a
    if (best) out.push({ ...dist, sec: Math.round(paceOf(best) * dist.km), from: best })
  }
  return out
}

/** The best Hyrox total in seconds, or null. */
export const hyroxBest = S => bestOf(S).total

/** A speed as text, in the sport's own way: "5:12 /km", "2:05 /100 m", "1:58 /500 m", "28.4 km/h". */
export function paceText(sport, secPerKm, fmt = n => String(n)) {
  if (secPerKm == null) return ''
  const unit = PACE_UNIT[sport] || 'km'
  if (unit === 'kmh') return fmt(Math.round(36000 / secPerKm) / 10) + ' km/h'
  const per = unit === '100m' ? secPerKm / 10 : unit === '500m' ? secPerKm / 2 : secPerKm
  const s = Math.round(per)
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + (unit === '100m' ? ' /100 m' : unit === '500m' ? ' /500 m' : ' /km')
}
