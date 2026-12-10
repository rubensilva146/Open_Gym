// Time in each heart-rate zone for a session from a watch (Weighty, December 2026): a Garmin saves
// the session and its heart rate to Health Connect, lib/health-sync.js reads the samples over the
// session and this turns them into seconds per zone, the five Garmin zones as a share of the
// maximum heart rate (lib/cardio-plans.js ZONES). Pure.
//
//   activity.zones = [z1, z2, z3, z4, z5]   seconds, on the activity (lib/activities.js)
//   activity.hr = average bpm
import { ZONES } from './cardio-plans.js'

// A gap longer than this between two samples is not counted (the watch lost contact).
const GAP_S = 120
// Without a maximum heart rate set, the zones use this one.
export const DEFAULT_MAX_HR = 190

/** The zone (1 to 5) of `bpm` at `maxHr`; under zone 1 counts as zone 1, over 100% as zone 5. */
export function zoneOf(bpm, maxHr) {
  const pct = bpm / maxHr * 100
  for (let z = 5; z >= 2; z--) if (pct >= ZONES[z][0]) return z
  return 1
}

/**
 * Seconds per zone and the average from samples `[[ms, bpm], …]` (any order): each sample counts
 * until the next one, up to two minutes. Null without at least two usable samples.
 */
export function zonesOf(samples, maxHr = DEFAULT_MAX_HR) {
  const list = (Array.isArray(samples) ? samples : [])
    .map(s => [Number(s?.[0]), Number(s?.[1])])
    .filter(([t, b]) => t > 0 && b >= 30 && b <= 250)
    .sort((a, b) => a[0] - b[0])
  if (list.length < 2 || !(maxHr > 0)) return null
  const zones = [0, 0, 0, 0, 0]
  let sum = 0, secs = 0
  for (let i = 0; i < list.length - 1; i++) {
    const dt = Math.min(GAP_S, (list[i + 1][0] - list[i][0]) / 1000)
    if (!(dt > 0)) continue
    zones[zoneOf(list[i][1], maxHr) - 1] += dt
    sum += list[i][1] * dt
    secs += dt
  }
  if (!(secs > 0)) return null
  return { zones: zones.map(Math.round), hr: Math.round(sum / secs) }
}

/** A stored zones array read back: five whole seconds, or null. */
export function readZones(z) {
  if (!Array.isArray(z) || z.length !== 5) return null
  const out = z.map(v => Math.max(0, Math.round(Number(v) || 0)))
  return out.some(v => v > 0) ? out : null
}

/** "Z1 4 min · Z2 31 min · Z4 6 min": the zones with at least half a minute in them. */
export function zonesText(zones) {
  const z = readZones(zones)
  if (!z) return ''
  return z.map((s, i) => (s >= 30 ? 'Z' + (i + 1) + ' ' + Math.round(s / 60) + ' min' : null)).filter(Boolean).join(' · ')
}
