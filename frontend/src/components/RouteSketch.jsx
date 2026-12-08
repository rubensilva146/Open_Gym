import { sketchPath, decodePolyline } from '../lib/gps-run.js'

// A route's shape (lib/gps-run.js sketchPath), north up, with no map under it: no tiles to load,
// so it works offline and on the web the same. `segments` are point lists, or `route` the stored
// polylines of an activity. A filled dot marks the start, a ring the end.
export default function RouteSketch({ segments, route, w = 320, h = 180 }) {
  const segs = segments || (route || []).map(decodePolyline)
  const d = sketchPath(segs, w, h, 12)
  if (!d) return null
  const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number)
  const [sx, sy] = nums, ex = nums[nums.length - 2], ey = nums[nums.length - 1]
  return <svg className="route-sketch" viewBox={`0 0 ${w} ${h}`} role="img" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx={sx} cy={sy} r="5" fill="currentColor" />
    <circle cx={ex} cy={ey} r="5" fill="var(--bg, #000)" stroke="currentColor" strokeWidth="2.5" />
  </svg>
}
