// A Hyrox race, or a simulation of one (docs/WEIGHTY_ROADMAP.md, phase 3, idea 58): eight times
// 1 km of running, each followed by a station. The clock runs from the start; a tap at the end of
// each part records its split. Finished races are kept with their splits, so each part can be
// held against your best.
//
//   S.hyroxRuns = { '<id>': { d, splits: [sec × 16], _ts } }   a stamped map, one entry per race
//
// Pure: no React, no store.

export const STATIONS = [
  { name: 'SkiErg', dist: '1000 m' },
  { name: 'Sled push', dist: '50 m' },
  { name: 'Sled pull', dist: '50 m' },
  { name: 'Burpee broad jumps', dist: '80 m' },
  { name: 'Rowing', dist: '1000 m' },
  { name: 'Farmers carry', dist: '200 m' },
  { name: 'Sandbag lunges', dist: '100 m' },
  { name: 'Wall balls', dist: '100' },
]
/** The sixteen parts in order: run 1, station 1, run 2, … [{ kind: 'run' | 'station', n, name, dist }]. */
export const PARTS = STATIONS.flatMap((st, i) => [
  { kind: 'run', n: i + 1, name: 'Run {0}', dist: '1 km' },
  { kind: 'station', n: i + 1, name: st.name, dist: st.dist },
])

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/

/** Lap times (ms since the start, one per finished part) to splits in whole seconds. */
export function splitsOf(laps) {
  const out = []
  let prev = 0
  for (const t of laps || []) { out.push(Math.max(0, Math.round((t - prev) / 1000))); prev = t }
  return out
}

/** One stored race read back, or null for a removed or broken one. */
export function readRace(e) {
  if (!isMap(e) || !ISO.test(String(e.d || '')) || !Array.isArray(e.splits)) return null
  const splits = e.splits.map(Number)
  if (splits.length !== PARTS.length || splits.some(x => !Number.isFinite(x) || x < 0)) return null
  return { d: e.d, splits: splits.map(Math.round), total: splits.reduce((a, x) => a + Math.round(x), 0) }
}

/** Every race, newest first. */
export function racesOf(S) {
  const map = isMap(S?.hyroxRuns) ? S.hyroxRuns : {}
  const out = []
  for (const [id, e] of Object.entries(map)) { const r = readRace(e); if (r) out.push({ id, ...r }) }
  return out.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.total - b.total))
}

/** The best of every part over all races, and the best total: { parts: [sec or null × 16], total }. */
export function bestOf(S) {
  const races = racesOf(S)
  return {
    parts: PARTS.map((_, i) => (races.length ? Math.min(...races.map(r => r.splits[i])) : null)),
    total: races.length ? Math.min(...races.map(r => r.total)) : null,
  }
}
