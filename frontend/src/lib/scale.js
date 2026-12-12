// Weighty: what a smart scale saved in the phone's health hub, put to use. The readings arrive in
// this phone's own file (lib/health-sync.js, lib/health-read.js mergeBodyComp); the latest two are
// copied into the profile as S.scaleComp so the Home card and the nutrition goals can read them at
// once, on any device:
//
//   S.scaleComp = { t, fat, lean, prev: { t, fat, lean } | null }   fat in %, lean in kg
//
// Pure helpers; tested in scale.test.js.

const DAY = 24 * 3600e3
// Readings within this long of each other count as one weigh-in (fat and lean come a second apart).
const SAME_WEIGH_IN_MS = 6 * 3600e3
// How old a lean-mass reading may be and still drive the nutrition goals.
export const LEAN_FRESH_DAYS = 30

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0)
const r1 = v => Math.round(v * 10) / 10

// The reading of `list` closest to `t`, within a few hours, or null.
function near(list, t) {
  let best = null
  for (const x of list) if (Math.abs(x.t - t) <= SAME_WEIGH_IN_MS && (!best || Math.abs(x.t - t) < Math.abs(best.t - t))) best = x
  return best
}

// The weigh-ins with a fat or lean reading, newest first, as { t, fat, lean }.
function weighIns(body) {
  const fat = Array.isArray(body?.fat) ? body.fat : []
  const lean = Array.isArray(body?.lean) ? body.lean : []
  const times = [...fat, ...lean].map(x => num(x.t)).filter(t => t > 0).sort((a, b) => b - a)
  const out = []
  for (const t of times) {
    if (out.some(w => Math.abs(w.t - t) <= SAME_WEIGH_IN_MS)) continue
    const f = near(fat, t), l = near(lean, t)
    out.push({ t, fat: f ? r1(num(f.v)) : null, lean: l ? r1(num(l.v)) : null })
  }
  return out
}

/** What goes into S.scaleComp from the phone's body readings, or null with none. */
export function scaleSnapshot(body) {
  const list = weighIns(body)
  if (!list.length) return null
  const [last, prev] = list
  return { ...last, prev: prev || null }
}

/** The stored snapshot read back safely, or null. */
export function scaleCompOf(S) {
  const c = S?.scaleComp
  if (!c || typeof c !== 'object' || !(num(c.t) > 0)) return null
  const clean = x => (x && num(x.t) > 0 ? { t: num(x.t), fat: x.fat == null ? null : num(x.fat), lean: x.lean == null ? null : num(x.lean) } : null)
  return { ...clean(c), prev: clean(c.prev) }
}

/** The lean mass (kg) for the nutrition goals: the latest reading while fresh, else 0. */
export function leanKgOf(S, now = Date.now()) {
  const c = scaleCompOf(S)
  if (!c || !(c.lean > 0)) return 0
  return now - c.t <= LEAN_FRESH_DAYS * DAY ? c.lean : 0
}

/** The change since the reading before, per field: { fat, lean } (null where unknown). */
export function scaleChange(c) {
  if (!c?.prev) return { fat: null, lean: null }
  const d = (a, b) => (a == null || b == null ? null : r1(a - b))
  return { fat: d(c.fat, c.prev.fat), lean: d(c.lean, c.prev.lean) }
}

/** One kind's readings of the last `days` days as LineChart points ({ t, y }). */
export function bodyPoints(body, kind, days = 90, now = Date.now()) {
  const list = Array.isArray(body?.[kind]) ? body[kind] : []
  return list.filter(x => num(x.t) > now - days * DAY && num(x.v) > 0).map(x => ({ t: num(x.t), y: r1(num(x.v)) }))
}
