// Planned workouts into Google Calendar (or any calendar), with no server (Plan → Calendar). The
// signed-in feed (components/CalendarFeed.jsx) keeps a calendar up to date by itself; this works
// for everyone, the guest mode and the phone on its own included:
//
//   - googleLink: one session as a Google Calendar "new event" link, at the time the person trains.
//   - plannedIcs: the coming weeks' sessions as an .ics file that Google Calendar, Apple Calendar
//     and Outlook import, each a timed event with a reminder before it. Every event has a stable
//     UID, so importing again a week later updates the sessions instead of doubling them.
//
// What a day holds is the app's own rule (history.js effectiveRoutineIds), the one Home shows.
import { effectiveRoutineIds } from './history.js'

export const ICS_WEEKS = [2, 4, 8]

const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const pad = n => String(n).padStart(2, '0')

/** "07:30" read back: { h, m } or the 18:00 default. */
export function readTime(v) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || ''))
  if (!m || +m[1] > 23 || +m[2] > 59) return { h: 18, m: 0 }
  return { h: +m[1], m: +m[2] }
}

/** Local floating date-time "20261208T183000" (no zone: the calendar's own zone applies). */
export function localStamp(iso, time, addMin = 0) {
  const { h, m } = readTime(time)
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), h, m + addMin))
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`
}

/** The planned sessions from `from` for `days` days: [{ iso, routines: [{ id, name, ex }] }]. */
export function plannedDays(S, from, days, today = from) {
  const out = []
  const routines = new Map((S?.routines || []).map(r => [r.id, r]))
  const doc = { ...S, routines: S?.routines || [], workouts: S?.workouts || [], week: S?.week || {}, dayPlan: S?.dayPlan || {}, queue: S?.queue || { ids: [] } }
  for (let i = 0; i < days; i++) {
    const iso = addDays(from, i)
    let ids = []
    try { ids = effectiveRoutineIds(doc, iso, today) } catch { ids = [] }
    const rs = ids.map(id => routines.get(id)).filter(r => r && (r.ex || []).length)
    if (rs.length) out.push({ iso, routines: rs })
  }
  return out
}

/** How long a day's session takes, in minutes: its routines' own estimate, else 60. */
export function sessionMinutes(routines) {
  const sets = routines.reduce((a, r) => a + (r.ex || []).reduce((b, e) => b + Math.max(1, Math.min(10, Number(e.sets) || (Array.isArray(e.sets) ? e.sets.length : 0) || 3)), 0), 0)
  return Math.max(30, Math.min(180, Math.round(sets * 2.5 / 15) * 15 || 60))
}

const dayTitle = (routines, app) => routines.map(r => r.name || 'Workout').join(' + ') + (app ? ` · ${app}` : '')

/** A Google Calendar link that opens a new event for that day's session. */
export function googleLink({ iso, routines }, { time = '18:00', app = 'Weighty', details = '' } = {}) {
  const min = sessionMinutes(routines)
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: dayTitle(routines, app),
    dates: `${localStamp(iso, time)}/${localStamp(iso, time, min)}`,
    details,
  })
  return 'https://calendar.google.com/calendar/render?' + q.toString()
}

/** RFC 5545 text: backslash, semicolon, comma and line breaks escaped, controls dropped. */
export function icsText(v) {
  return String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** A content line folded at 75 octets. */
export function fold(line) {
  const enc = new TextEncoder()
  const out = []
  let cur = '', n = 0
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0 }
    cur += ch; n += b
  }
  out.push(cur)
  return out.join('\r\n ')
}

const utcStamp = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')

/**
 * The .ics file of the next `weeks` weeks of sessions from `today`, at `time`, each with a
 * reminder `alarm` minutes before (0 for none). `names(id)` gives an exercise's name.
 */
export function plannedIcs(S, { today, weeks = 4, time = '18:00', alarm = 30, app = 'Weighty', names = id => id, now = Date.now() } = {}) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Weighty//Planned workouts//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsText(app)]
  for (const day of plannedDays(S, today, weeks * 7, today)) {
    const min = sessionMinutes(day.routines)
    const ex = day.routines.flatMap(r => (r.ex || []).slice(0, 30).map(e => names(e.id)))
    lines.push('BEGIN:VEVENT',
      'UID:' + icsText(`weighty-${day.iso}-${day.routines.map(r => String(r.id).slice(0, 40)).join('-')}`),
      'DTSTAMP:' + utcStamp(now),
      'DTSTART:' + localStamp(day.iso, time), 'DTEND:' + localStamp(day.iso, time, min),
      'SUMMARY:' + icsText(dayTitle(day.routines, app)),
      ...(ex.length ? ['DESCRIPTION:' + icsText(ex.join('\n'))] : []),
      'CATEGORIES:' + icsText(app))
    if (alarm > 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(dayTitle(day.routines, '')), `TRIGGER:-PT${Math.round(alarm)}M`, 'END:VALARM')
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
