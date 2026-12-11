// A run, walk, ride or hike recorded with the phone's GPS (the GPS screen, gone in Weighty; routes from before still read back). Pure helpers: the
// page feeds them the positions navigator.geolocation hands it and keeps the result.
//
// What a point has to pass to count (acceptPoint): a fix of 35 m or better, a time after the last
// one, and a speed the sport can reach (a jump across town is a bad fix, not a sprint). A step of
// less than 3 m is GPS jitter while standing still: it is not added, so a red light adds no
// distance. A pause starts a new segment, and no distance is counted across the gap.
//
// The route is stored on the activity (lib/activities.js `route`) as one encoded polyline per
// segment (the Google polyline format, 5 decimals, about a metre), thinned to a point every 10 m
// or so, so an hour's run is a few kilobytes in the synced document.

export const MAX_ACCURACY = 35
export const MIN_STEP = 3
export const GPS_SPORTS = ['run', 'hike', 'ride']
// Metres per second a sport can reach: above it the fix is wrong.
const MAX_SPEED = { run: 9, hike: 4, ride: 25 }
export const ROUTE_MAX = 60000

const R = 6371008.8
const rad = d => d * Math.PI / 180

/** Metres between two points ({ lat, lng }). */
export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** An empty track: segments of points ({ lat, lng, t }), metres so far. */
export const emptyTrack = () => ({ segs: [[]], m: 0 })

/** The track with a new segment begun (after a pause). */
export function breakTrack(track) {
  const last = track.segs[track.segs.length - 1]
  if (!last.length) return track
  return { ...track, segs: [...track.segs, []] }
}

/**
 * Whether `p` ({ lat, lng, t, acc }) counts after `prev` (the segment's last point, or null):
 * 'ok', 'still' (too close, nothing to add) or 'bad' (a poor or impossible fix).
 */
export function acceptPoint(prev, p, sport = 'run') {
  if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) return 'bad'
  if (Number(p.acc) > MAX_ACCURACY) return 'bad'
  if (!prev) return 'ok'
  if (!(p.t > prev.t)) return 'bad'
  const d = haversine(prev, p)
  if (d < MIN_STEP) return 'still'
  const v = d / ((p.t - prev.t) / 1000)
  return v > (MAX_SPEED[sport] || MAX_SPEED.run) ? 'bad' : 'ok'
}

/** The track with `p` added when it counts (the same track when it does not). */
export function addPoint(track, p, sport = 'run') {
  const segs = track.segs
  const seg = segs[segs.length - 1]
  const prev = seg[seg.length - 1] || null
  if (acceptPoint(prev, p, sport) !== 'ok') return track
  const pt = { lat: p.lat, lng: p.lng, t: p.t }
  return { segs: [...segs.slice(0, -1), [...seg, pt]], m: track.m + (prev ? haversine(prev, pt) : 0) }
}

/** Milliseconds of moving time from laps [[start, end|null], ...] (an open lap runs to `now`). */
export function clockMs(laps, now = Date.now()) {
  let ms = 0
  for (const [a, b] of laps || []) ms += Math.max(0, (b ?? now) - a)
  return ms
}

/** Seconds per km as "m:ss", or '-' with no distance yet. */
export function paceText(sec, km) {
  if (!(km > 0.01) || !(sec > 0)) return '-'
  const s = Math.round(sec / km)
  if (s >= 3600) return '-'
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Km per hour, one decimal. */
export const speedKmh = (sec, km) => (sec > 0 ? Math.round(km / (sec / 3600) * 10) / 10 : 0)

/**
 * The time of each full kilometre: [{ km: 1, sec }, ...], from the points' own times, the crossing
 * placed between the two points either side of it. Time paused (between segments) is not counted.
 */
export function splitsKm(track) {
  const out = []
  let m = 0, ms = 0, lastMs = 0, next = 1000
  for (const seg of track.segs) {
    for (let i = 1; i < seg.length; i++) {
      const a = seg[i - 1], b = seg[i]
      const d = haversine(a, b), dt = b.t - a.t
      while (m + d >= next && d > 0) {
        const f = (next - m) / d
        const at = ms + dt * f
        out.push({ km: next / 1000, sec: Math.round((at - lastMs) / 1000) })
        lastMs = at
        next += 1000
      }
      m += d; ms += dt
    }
  }
  return out
}

/** Points about `every` metres apart (first and last kept), for storing. */
export function thin(points, every = 10) {
  if (points.length <= 2) return points.slice()
  const out = [points[0]]
  for (let i = 1; i < points.length - 1; i++) if (haversine(out[out.length - 1], points[i]) >= every) out.push(points[i])
  out.push(points[points.length - 1])
  return out
}

function encodeNum(v) {
  let n = v < 0 ? ~(v << 1) : v << 1
  let s = ''
  while (n >= 0x20) { s += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>= 5 }
  return s + String.fromCharCode(n + 63)
}

/** Points ({ lat, lng }) as an encoded polyline (precision 5). */
export function encodePolyline(points) {
  let lat = 0, lng = 0, s = ''
  for (const p of points) {
    const la = Math.round(p.lat * 1e5), ln = Math.round(p.lng * 1e5)
    s += encodeNum(la - lat) + encodeNum(ln - lng)
    lat = la; lng = ln
  }
  return s
}

/** An encoded polyline back to points; [] for anything that is not one. */
export function decodePolyline(str) {
  if (typeof str !== 'string') return []
  const out = []
  let i = 0, lat = 0, lng = 0
  const num = () => {
    let shift = 0, res = 0, b
    do {
      if (i >= str.length) return null
      b = str.charCodeAt(i++) - 63
      if (b < 0 || b > 63) return null
      res |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20 && shift < 35)
    return res & 1 ? ~(res >> 1) : res >> 1
  }
  while (i < str.length) {
    const a = num(); if (a == null) return []
    const b = num(); if (b == null) return []
    lat += a; lng += b
    out.push({ lat: lat / 1e5, lng: lng / 1e5 })
  }
  return out
}

/** The route to store: one polyline per segment with two points or more, within ROUTE_MAX characters. */
export function routeOf(track) {
  const out = []
  let n = 0
  for (const seg of track.segs) {
    if (seg.length < 2) continue
    let pts = thin(seg, 10)
    let s = encodePolyline(pts)
    // A very long route is thinned further rather than cut short.
    for (let every = 20; n + s.length > ROUTE_MAX && every <= 320; every *= 2) s = encodePolyline(pts = thin(seg, every))
    if (n + s.length > ROUTE_MAX) break
    out.push(s); n += s.length
  }
  return out
}

/** A stored route read back: an array of polyline strings, or null. */
export function readRoute(v) {
  if (!Array.isArray(v)) return null
  const out = []
  let n = 0
  for (const s of v.slice(0, 50)) {
    if (typeof s !== 'string' || !s || /[^\x3f-\x7e]/.test(s)) continue
    if (n + s.length > ROUTE_MAX) break
    out.push(s); n += s.length
  }
  return out.length ? out : null
}

/**
 * An SVG path ("M x y L ...") of the route's segments fitted into w × h with `pad`, north up, the
 * longitude scaled by the latitude so the shape is not stretched. '' with nothing to draw.
 */
export function sketchPath(segments, w = 300, h = 180, pad = 8) {
  const segs = segments.filter(s => s.length >= 2)
  if (!segs.length) return ''
  const all = segs.flat()
  const lat0 = all.reduce((a, p) => a + p.lat, 0) / all.length
  const k = Math.cos(rad(lat0))
  const xs = all.map(p => p.lng * k), ys = all.map(p => p.lat)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const s = Math.min((w - 2 * pad) / Math.max(maxX - minX, 1e-9), (h - 2 * pad) / Math.max(maxY - minY, 1e-9))
  const ox = (w - (maxX - minX) * s) / 2, oy = (h - (maxY - minY) * s) / 2
  const r1 = v => Math.round(v * 10) / 10
  return segs.map(seg => seg.map((p, i) => (i ? 'L' : 'M') + r1(ox + (p.lng * k - minX) * s) + ' ' + r1(h - oy - (p.lat - minY) * s)).join(' ')).join(' ')
}

/** The activity a finished recording makes (lib/activities.js shape). */
export function runActivity({ sport, track, ms, startedAt, day }) {
  const km = Math.round(track.m / 10) / 100
  return {
    d: day, sport, min: Math.max(1, Math.round(ms / 60000)),
    ...(km > 0 ? { km } : {}),
    at: startedAt,
    route: routeOf(track),
    src: 'gps',
  }
}
