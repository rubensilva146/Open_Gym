import { describe, expect, it } from 'vitest'
import { CARDIO_PLANS, sessionsOf, planProgress, sessionTimer, withSessionDone, cardioPlanOf, planById, zoneBpm, maxHrOf } from './cardio-plans.js'
import { LIBRARY, libraryItem } from './wod-library.js'
import { PARTS, splitsOf, racesOf, bestOf } from './hyrox.js'
import { cardioRecords, runBests, paceText } from './cardio-records.js'
import { cleanWod, segmentsOf, roundsOf, cuesBetween, minutesOf, PREP, stateAt } from './wod-timer.js'
import { SPORTS } from './activities.js'

describe('running intervals and steps in the timer', () => {
  it('plays warm-up, intervals and cool-down', () => {
    const cfg = cleanWod({ mode: 'intervals', warm: 1, work: 60, rest: 30, rounds: 3, cool: 1 })
    expect(segmentsOf(cfg).map(s => s.kind)).toEqual(['prep', 'warm', 'work', 'rest', 'work', 'rest', 'work', 'cool'])
    expect(roundsOf(cfg)).toBe(3)
    expect(minutesOf(cfg)).toBe(6)
    expect(cuesBetween(cfg, (PREP + 59.5) * 1000, (PREP + 60.5) * 1000)).toEqual(['go'])
  })
  it('keeps a list of steps', () => {
    const cfg = cleanWod({ mode: 'steps', steps: [{ kind: 'warm', sec: 300 }, { kind: 'work', sec: 60 }, { kind: 'bad', sec: 5 }], title: 'x' })
    expect(cfg.steps).toHaveLength(2)
    expect(cleanWod({ mode: 'steps', steps: [] }).mode).toBe('emom')
  })
})

describe('cardio plans', () => {
  it('gives every plan three or four sessions a week, each a usable timer with its zones', () => {
    for (const p of CARDIO_PLANS) {
      for (const wk of p.weeks) expect(wk.length === 3 || (p.zones && wk.length === 4), p.id).toBe(true)
      for (const s of sessionsOf(p)) {
        const c = cleanWod(sessionTimer(p, s))
        expect(c.mode).toBe('steps')
        expect(c.steps.length).toBe(s.steps.length)   // nothing cut off
        expect(c.steps.at(-2).kind).toBe('work')   // no walk right before the cool-down
        for (const x of c.steps) expect(x.z >= 1 && x.z <= 5, p.id + ' ' + s.key).toBe(true)
      }
    }
    expect(CARDIO_PLANS.map(p => p.id)).toEqual(['c5k', 'c10k', 'chalf', 'base', 'vo2', 'f5k', 'cmar'])
    expect(sessionsOf(planById('cmar')).at(-1)).toMatchObject({ title: 'Race: marathon', min: 250 })
    expect(sessionsOf(CARDIO_PLANS[0])).toHaveLength(27)
    expect(sessionsOf(CARDIO_PLANS[0]).at(-1).min).toBe(40)
  })
  it('gives each zone its beats per minute from the maximum heart rate', () => {
    expect(zoneBpm(2, 190)).toEqual([114, 133])
    expect(zoneBpm(5, 190)).toEqual([171, 190])
    expect(zoneBpm(2, null)).toBe(null)
    expect(maxHrOf({ maxHr: 188 })).toBe(188)
    expect(maxHrOf({ maxHr: 90 })).toBe(null)
    expect(stateAt(sessionTimer(planById('vo2'), sessionsOf(planById('vo2'))[0]), 10000 + 5 * 60000 + 1000)).toMatchObject({ kind: 'work', z: 5 })
  })
  it('follows where you are', () => {
    let S = { cardioPlan: { id: 'c5k', start: '2026-12-01', done: {} } }
    expect(planProgress(S)).toMatchObject({ done: 0, total: 27, next: { week: 1, n: 1 } })
    S = { cardioPlan: withSessionDone(S.cardioPlan, '1-1', '2026-12-01') }
    expect(planProgress(S).next).toMatchObject({ week: 1, n: 2 })
    expect(cardioPlanOf({ cardioPlan: { id: 'nope' } })).toBe(null)
  })
})

describe('library', () => {
  it('has clean timers and unique ids', () => {
    expect(new Set(LIBRARY.map(x => x.id)).size).toBe(LIBRARY.length)
    for (const x of LIBRARY) if (!x.race) expect(cleanWod(x.cfg).mode).toBe(x.cfg.mode)
    expect(libraryItem('hyrox').race).toBe(true)
    for (const x of LIBRARY) if (x.sport) expect(SPORTS).toContain(x.sport)
  })
})

describe('hyrox', () => {
  it('turns laps into splits and keeps the best of each part', () => {
    expect(PARTS).toHaveLength(16)
    expect(splitsOf([300000, 540000, 800500])).toEqual([300, 240, 261])
    const a = Array(16).fill(300), b = Array(16).fill(280); b[3] = 400
    const S = { hyroxRuns: { r1: { d: '2026-12-01', splits: a, _ts: 1 }, r2: { d: '2026-12-05', splits: b, _ts: 1 }, r3: { _ts: 2 } } }
    expect(racesOf(S).map(r => r.id)).toEqual(['r2', 'r1'])
    expect(bestOf(S).parts[3]).toBe(300)
    expect(bestOf(S).parts[0]).toBe(280)
    expect(bestOf(S).total).toBe(280 * 15 + 400)
  })
})

describe('cardio records', () => {
  const S = { activities: {
    a: { d: '2026-12-01', sport: 'run', min: 30, km: 6, _ts: 1 },
    b: { d: '2026-12-03', sport: 'run', min: 60, km: 10.2, _ts: 1 },
    c: { d: '2026-12-04', sport: 'run', min: 4, km: 0.8, _ts: 1 },
    d: { d: '2026-12-05', sport: 'rope', min: 20, _ts: 1 },
  } }
  it('finds the longest, farthest and fastest', () => {
    const [run, rope] = cardioRecords(S)
    expect(run).toMatchObject({ sport: 'run', count: 3, longest: { min: 60 }, farthest: { km: 10.2 }, fastest: { km: 6 }, pace: 300 })
    expect(rope).toMatchObject({ sport: 'rope', longest: { min: 20 }, fastest: null })
  })
  it('estimates the classic distances', () => {
    expect(runBests(S).map(x => [x.label, x.sec])).toEqual([['5 km', 1500], ['10 km', 3529]])
    expect(paceText('run', 300)).toBe('5:00 /km')
    expect(paceText('ride', 120)).toBe('30 km/h')
    expect(paceText('swim', 1200)).toBe('2:00 /100 m')
  })
})
