import { describe, it, expect } from 'vitest'
import { haversine, emptyTrack, addPoint, breakTrack, acceptPoint, splitsKm, paceText, encodePolyline, decodePolyline, routeOf, readRoute, sketchPath, clockMs, runActivity } from './gps-run.js'
import { readActivity } from './activities.js'
import { plannedDays, plannedIcs, googleLink, localStamp, sessionMinutes } from './calendar-export.js'
import { colName, sheetXml, sheetName, buildXlsx, workbookSheets, xmlText } from './export-xlsx.js'
import { readZip } from './zip.js'
import { readLock, lockOnReturn } from './app-lock.js'

// A point `m` metres north of (38.7, -9.1), `s` seconds in.
const north = (m, s) => ({ lat: 38.7 + m / 111195, lng: -9.1, t: s * 1000, acc: 5 })

describe('gps run', () => {
  it('measures distance along the points', () => {
    expect(haversine({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111195, -1)
    let tr = emptyTrack()
    for (let i = 0; i <= 10; i++) tr = addPoint(tr, north(i * 100, i * 30))
    expect(tr.m).toBeCloseTo(1000, -1)
  })
  it('drops poor fixes, jitter and impossible jumps', () => {
    expect(acceptPoint(null, { ...north(0, 0), acc: 80 })).toBe('bad')
    expect(acceptPoint(north(0, 0), north(1, 1))).toBe('still')
    expect(acceptPoint(north(0, 0), north(500, 10))).toBe('bad')
    expect(acceptPoint(north(0, 0), north(200, 10), 'ride')).toBe('ok')
  })
  it('counts no distance across a pause', () => {
    let tr = addPoint(addPoint(emptyTrack(), north(0, 0)), north(100, 30))
    tr = breakTrack(tr)
    tr = addPoint(tr, north(300, 200))
    tr = addPoint(tr, north(400, 230))
    expect(tr.segs.length).toBe(2)
    expect(tr.m).toBeCloseTo(200, -1)
  })
  it('splits each kilometre', () => {
    let tr = emptyTrack()
    for (let i = 0; i <= 25; i++) tr = addPoint(tr, north(i * 100, i * 30))
    expect(splitsKm(tr)).toEqual([{ km: 1, sec: 300 }, { km: 2, sec: 300 }])
    expect(paceText(1500, 5)).toBe('5:00')
    expect(paceText(10, 0)).toBe('-')
  })
  it('round-trips a polyline and stores the route on the activity', () => {
    const pts = [{ lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }, { lat: 43.252, lng: -126.453 }]
    expect(encodePolyline(pts)).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@')
    expect(decodePolyline(encodePolyline(pts))).toEqual(pts)
    expect(decodePolyline('not a polyline ~')).toEqual([])
    let tr = emptyTrack()
    for (let i = 0; i <= 20; i++) tr = addPoint(tr, north(i * 50, i * 15))
    const route = routeOf(tr)
    expect(route.length).toBe(1)
    expect(readRoute(route)).toEqual(route)
    expect(readRoute([' bad'])).toBe(null)
    const a = runActivity({ sport: 'run', track: tr, ms: 300000, startedAt: 1, day: '2026-12-08' })
    expect(readActivity(a)).toMatchObject({ sport: 'run', min: 5, km: 1, src: 'gps', route })
    expect(sketchPath([decodePolyline(route[0])], 100, 100)).toMatch(/^M50 92 L/)
  })
  it('adds up the moving time', () => {
    expect(clockMs([[0, 1000], [5000, null]], 7000)).toBe(3000)
  })
})

describe('calendar export', () => {
  const S = {
    routines: [{ id: 'a', name: 'Push', ex: [{ id: '0025', sets: 3 }, { id: '0032', sets: 3 }] }, { id: 'b', name: 'Legs', ex: [] }],
    week: { 1: ['a'], 3: ['b'] }, dayPlan: {}, workouts: [],
  }
  it('lists the days with a session to do', () => {
    // 2026-12-07 is a Monday.
    const days = plannedDays(S, '2026-12-07', 14)
    expect(days.map(d => d.iso)).toEqual(['2026-12-07', '2026-12-14'])
  })
  it('makes a Google link and an .ics with reminders', () => {
    expect(localStamp('2026-12-07', '23:30', 60)).toBe('20261208T003000')
    expect(sessionMinutes(S.routines.slice(0, 1))).toBe(30)
    const link = googleLink({ iso: '2026-12-07', routines: [S.routines[0]] }, { time: '07:00' })
    expect(link).toContain('dates=20261207T070000%2F20261207T073000')
    expect(link).toContain('text=Push+%C2%B7+Weighty')
    const ics = plannedIcs(S, { today: '2026-12-07', weeks: 2, time: '18:00', alarm: 15, now: 0 })
    expect(ics.match(/BEGIN:VEVENT/g).length).toBe(2)
    expect(ics).toContain('DTSTART:20261214T180000')
    expect(ics).toContain('TRIGGER:-PT15M')
    expect(ics).toContain('UID:weighty-2026-12-07-a')
  })
})

describe('excel export', () => {
  it('names columns and sheets', () => {
    expect([0, 25, 26, 701, 702].map(colName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA'])
    const used = new Set()
    expect(sheetName('a/b', used)).toBe('a b')
    expect(sheetName('A b', used)).toBe('A b 2')
    expect(xmlText('<a & "b">')).toBe('&lt;a &amp; &quot;b&quot;&gt;')
  })
  it('writes numbers as numbers and text as text', () => {
    const x = sheetXml(['date', 'kg'], [['2026-12-08', '80.5'], ['0025', '']])
    expect(x).toContain('<c r="B2"><v>80.5</v></c>')
    expect(x).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">2026-12-08</t></is></c>')
    expect(x).toContain('<c r="A3" t="inlineStr"><is><t xml:space="preserve">0025</t></is></c>')
    expect(x).toContain('<c r="A1" s="1" t="inlineStr">')
  })
  it('builds a workbook that unzips into its parts', async () => {
    const S = {
      unit: 'kg', routines: [], customEx: [],
      workouts: [{ id: 'w', d: '2026-12-01', start: 1, end: 2, name: 'Push', entries: [{ id: '0025', sets: [{ w: 60, r: 8, done: true }] }] }],
      bodyweight: [{ d: '2026-12-01', w: 80 }], measurements: [],
      activities: { x: { d: '2026-12-02', sport: 'run', min: 30, km: 5, _ts: 1 } },
      foodLog: {},
    }
    const sheets = workbookSheets(S)
    expect(sheets.map(s => s.name)).toEqual(['Workouts', 'Body', 'Activities'])
    const blob = await buildXlsx(sheets, { now: new Date(2026, 11, 8) })
    const entries = await readZip(blob)
    const names = entries.map(e => e.name)
    expect(names).toContain('[Content_Types].xml')
    expect(names).toContain('xl/worksheets/sheet3.xml')
    const wb = await entries.find(e => e.name === 'xl/workbook.xml').blob.text()
    expect(wb).toContain('<sheet name="Activities" sheetId="3" r:id="rId3"/>')
  })
})

describe('app lock', () => {
  it('reads the setting and decides when to ask', () => {
    expect(readLock(null)).toEqual({ on: false, after: 1, photos: false })
    expect(readLock('{"on":true,"after":5}')).toEqual({ on: true, after: 5, photos: false })
    expect(readLock({ photos: true }).photos).toBe(true)
    expect(readLock({ on: true, after: 7 }).after).toBe(1)
    const lock = { on: true, after: 1 }
    expect(lockOnReturn(lock, null)).toBe(true)
    expect(lockOnReturn(lock, 1000, 30000)).toBe(false)
    expect(lockOnReturn(lock, 1000, 61000)).toBe(true)
    expect(lockOnReturn({ on: false, after: 0 }, null)).toBe(false)
  })
})
