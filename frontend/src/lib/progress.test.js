import { describe, expect, it } from 'vitest'
import { mainLifts, trendOf, nextTarget, predict, weeklyTonnage, monthTonnage, relativeStrength, strengthTimeline, liftGoalsOf, goalStatus, milestones, weekStart } from './progress.js'
import { e1rmSeries } from './onerm.js'

const DAY = 86400e3
const at = iso => new Date(iso + 'T12:00:00').getTime()
const iso = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
// A bench press every week for 8 weeks, 2.5 kg more each time (5 reps), and a squat twice.
const start = at('2026-10-05')
const bench = Array.from({ length: 8 }, (_, i) => ({ d: iso(start + i * 7 * DAY), start: start + i * 7 * DAY, end: start + i * 7 * DAY + 3600e3,
  entries: [{ id: '0025', sets: [{ w: 80 + 2.5 * i, r: 5, done: true }, { w: 80 + 2.5 * i, r: 5, done: true }] }] }))
const squat = [0, 3].map(i => ({ d: iso(start + i * 7 * DAY + DAY), start: start + i * 7 * DAY + DAY, end: start + i * 7 * DAY + DAY + 3600e3,
  entries: [{ id: '0043', sets: [{ w: 120, r: 5, done: true }] }] }))
const S = { unit: 'kg', workouts: [...bench, ...squat].sort((a, b) => a.start - b.start), bodyweight: [{ d: '2026-10-01', w: 80, t: at('2026-10-01') }] }
const now = start + 7 * 7 * DAY + DAY

describe('main lifts and the trend', () => {
  it('finds the lifts and their pace', () => {
    expect(mainLifts(S)).toEqual(['0025', '0043'])
    const tr = trendOf(e1rmSeries(S, '0025'), now)
    expect(tr.perWeek).toBeCloseTo(2.9, 1)
    expect(nextTarget(107.3)).toBe(110)
    expect(nextTarget(221, 'lb')).toBe(230)
    const p = predict(e1rmSeries(S, '0025'), 120, now)
    expect(p.weeks).toBeGreaterThan(1)
    expect(p.weeks).toBeLessThan(4)
    expect(predict(e1rmSeries(S, '0043'), 200, now)).toBe(null)
  })
})

describe('tonnage', () => {
  it('adds up the weeks and the months', () => {
    expect(weekStart('2026-12-09')).toBe('2026-12-07')
    const wk = weeklyTonnage(S, { weeks: 4, today: iso(now) })
    expect(wk).toHaveLength(4)
    expect(wk.at(-1).v).toBe(2 * 5 * 97.5)
    const m = monthTonnage(S, '2026-11-20')
    expect(m.now).toBeGreaterThan(0)
    expect(m.before).toBeGreaterThan(0)
  })
})

describe('body weight × strength', () => {
  it('reads a lift as a multiple of body weight', () => {
    const r = relativeStrength(S, e1rmSeries(S, '0025'), now)
    expect(r.now).toBeCloseTo(113.75 / 80, 1)
    expect(relativeStrength({ ...S, bodyweight: [] }, e1rmSeries(S, '0025'), now)).toBe(null)
  })
})

describe('timeline, goals, milestones', () => {
  it('marks the round numbers', () => {
    const tl = strengthTimeline(S, ['0025'])
    expect(tl.map(x => x.w)).toEqual([110, 100, 93.3])
    expect(tl.at(-1).first).toBe(true)
  })
  it('says whether a goal is on track', () => {
    const G = { ...S, liftGoals: { g1: { ex: '0025', w: 120, by: iso(now + 10 * 7 * DAY), _ts: 1 }, g2: { _ts: 1 }, g3: { ex: '0025', w: 100, by: '2026-01-01', _ts: 1 } } }
    const goals = liftGoalsOf(G)
    expect(goals.map(g => g.id)).toEqual(['g3', 'g1'])
    expect(goalStatus(G, goals[0], now).state).toBe('done')
    expect(goalStatus(G, goals[1], now).state).toBe('ontrack')
    expect(goalStatus(G, { ...goals[1], w: 200 }, now).state).toBe('behind')
  })
  it('fills in the milestones quietly', () => {
    const m = milestones(S)
    expect(m.find(x => x.id === 'w10')).toMatchObject({ done: true, d: S.workouts[9].d })
    expect(m.find(x => x.id === 'w50').done).toBe(false)
    expect(m.find(x => x.id === 't10000').done).toBe(false)
    expect(m.find(x => x.id === 'bwbench').done).toBe(true)
    expect(m.find(x => x.id === 'bwsquat').done).toBe(true)
    expect(m.find(x => x.id === 'bwdeadlift').done).toBe(false)
  })
})
