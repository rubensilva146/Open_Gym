import { describe, it, expect } from 'vitest'
import { plansOfKind, planById, sessionsOf, startPlan, markSession, planProgress, cardioPlanOf, sessionDay, planSessionsOn, LEVELS } from './cardio-plans.js'
import { KINDS, cardioTabsOf, cardioKindsShown, withCardioTab, trimGoneCardio, isGoneActivity, dayPlanOf, kindOfRoutine, readPlanItem, kindsShown, tabsOf, withTab } from './training-menu.js'
import { zonesOf, zoneOf, zonesText, readZones } from './hr-zones.js'
import { readActivity, activityFromHealth } from './activities.js'

describe('the cardio modalities', () => {
  it('are five, and the gone ones are no longer guessed', () => {
    expect(KINDS.cardio).toEqual(['run', 'swim', 'ride', 'row', 'walk'])
    expect(kindOfRoutine({}, { id: 'r', name: 'Corda' })).toBe('gym')
  })
  it('keep your order and the ones you hid', () => {
    const S = { cardioTabs: { order: ['walk', 'run', 'nope'], hidden: ['row'] } }
    expect(cardioTabsOf(S).map(x => x.kind)).toEqual(['walk', 'run', 'swim', 'ride', 'row'])
    expect(cardioKindsShown(S)).toEqual(['walk', 'run', 'swim', 'ride'])
    expect(withCardioTab(S, 'ride', { by: -1 })).toEqual({ order: ['walk', 'run', 'ride', 'swim', 'row'], hidden: ['row'] })
    expect(withCardioTab(S, 'row', { hide: false }).hidden).toEqual([])
    expect(cardioKindsShown({})).toEqual(KINDS.cardio)
  })
  it('remove the elliptical, stairs and rope sessions once, as stamped removals', () => {
    const S = {
      activities: { a: { d: '2026-12-01', sport: 'rope', min: 10 }, b: { d: '2026-12-01', sport: 'other', min: 20, title: 'Elíptica' }, c: { d: '2026-12-01', sport: 'run', min: 30 }, e: { d: '2026-12-01', sport: 'other', min: 20, title: 'Padel' } },
      trainingPlan: { x: { kind: 'stairs' }, y: { kind: 'run' } },
      routineKinds: { r: { kind: 'elliptical' } },
      cardioGoals: [{ kind: 'rope', unit: 'min', v: 30 }, { kind: 'run', unit: 'km', v: 10 }],
    }
    expect(trimGoneCardio(S, 5)).toBe(5)
    expect(S.activities.a).toEqual({ _ts: 5 })
    expect(S.activities.b).toEqual({ _ts: 5 })
    expect(S.activities.c.sport).toBe('run')
    expect(S.activities.e.title).toBe('Padel')
    expect(S.trainingPlan.y.kind).toBe('run')
    expect(S.routineKinds.r.kind).toBe('gym')
    expect(S.cardioGoals).toEqual([{ kind: 'run', unit: 'km', v: 10 }])
    expect(trimGoneCardio(S, 6)).toBe(0)
    expect(isGoneActivity({ sport: 'stairs' })).toBe(true)
  })
})

describe('plans for every modality', () => {
  it('has three levels of four, six and eight weeks, three sessions a week, by zone', () => {
    for (const kind of ['swim', 'ride', 'row', 'walk']) {
      const ps = plansOfKind(kind)
      expect(ps.map(p => p.weeks.length)).toEqual([4, 6, 8])
      for (const p of ps) {
        expect(p.zones).toBe(true)
        for (const wk of p.weeks) expect(wk).toHaveLength(3)
        for (const s of sessionsOf(p)) for (const x of s.steps) expect(x.z).toBeGreaterThanOrEqual(1)
      }
    }
    expect(LEVELS.map(L => L.z)).toEqual([3, 4, 5])
    expect(plansOfKind('run').length).toBe(7)
    expect(planById('swim-2').kind).toBe('swim')
  })
  it('follows one plan per modality, and reads the old running plan', () => {
    const S = { cardioPlan: { id: 'c5k', start: '2026-12-01', done: {} } }
    expect(planProgress(S, 'run').plan.id).toBe('c5k')
    startPlan(S, 'row-1', '2026-12-07')
    markSession(S, 'row', '1-1', '2026-12-07')
    expect(planProgress(S, 'row')).toMatchObject({ done: 1, next: { key: '1-2' } })
    expect(planProgress(S, 'run').plan.id).toBe('c5k')
    markSession(S, 'row', '1-1', null)
    expect(planProgress(S, 'row').done).toBe(0)
    expect(cardioPlanOf({ cardioPlans: { swim: { id: 'row-1' } } }, 'swim')).toBe(null)
  })
  it('puts the sessions on their days, and a missed one waits on today', () => {
    const p = planById('ride-1')
    const [a, b, c, d] = sessionsOf(p)
    expect([a, b, c, d].map(s => sessionDay(p, '2026-12-07', s))).toEqual(['2026-12-07', '2026-12-09', '2026-12-11', '2026-12-14'])
    const S = { routines: [], dayPlan: {}, week: {} }
    startPlan(S, 'ride-1', '2026-12-07')
    expect(planSessionsOn(S, '2026-12-10', '2026-12-10', ['ride']).map(x => x.session.key)).toEqual(['1-1'])
    expect(planSessionsOn(S, '2026-12-11', '2026-12-10', ['ride']).map(x => x.session.key)).toEqual(['1-3'])
    expect(planSessionsOn(S, '2026-12-06', '2026-12-10', ['ride'])).toEqual([])
    const day = dayPlanOf(S, '2026-12-10', '2026-12-10')
    expect(day).toHaveLength(1)
    expect(day[0]).toMatchObject({ kind: 'ride', section: 'cardio', done: false })
    markSession(S, 'ride', '1-1', '2026-12-10')
    expect(dayPlanOf(S, '2026-12-10', '2026-12-10').find(x => x.planSession.session.key === '1-1').done).toBe(true)
  })
})

describe('heart-rate zones of a watch session', () => {
  it('counts the seconds in each zone and the average', () => {
    const s = []
    for (let i = 0; i <= 60; i++) s.push([1000 + i * 60000, i < 10 ? 110 : i < 50 ? 130 : 170])
    expect(zonesOf(s, 190)).toEqual({ zones: [600, 2400, 0, 600, 0], hr: 133 })
    expect(zoneOf(80, 190)).toBe(1)
    expect(zoneOf(200, 190)).toBe(5)
    expect(zonesOf([[1, 120]], 190)).toBe(null)
  })
  it('skips a gap and reads back what it stored', () => {
    expect(zonesOf([[1000, 120], [601000, 120], [661000, 120]], 190).zones[1]).toBe(180)
    expect(zonesText([60, 1800, 0, 20, 0])).toBe('Z1 1 min · Z2 30 min')
    expect(readZones([1, 2])).toBe(null)
    expect(readActivity({ d: '2026-12-01', sport: 'run', min: 30, zones: [0, 1800, 0, 0, 0], hr: 140 })).toMatchObject({ zones: [0, 1800, 0, 0, 0], hr: 140 })
  })
})

describe('the strength divisions (Weighty)', () => {
  it('reads HIIT, CrossFit and functional as one division with WOD', () => {
    const S = { routines: [{ id: 'a', name: 'Tabata 20', ex: [] }, { id: 'b', name: 'Treino A', ex: [] }], routineKinds: { b: { kind: 'functional', _ts: 1 } } }
    expect(kindOfRoutine(S, S.routines[0])).toBe('wod')
    expect(kindOfRoutine(S, S.routines[1])).toBe('wod')
    expect(readPlanItem({ kind: 'hiit', order: 1 }).kind).toBe('wod')
    expect(KINDS.strength).toEqual(['gym', 'wod', 'hyrox'])
  })
  it('keeps the tabs in your order and hides the ones you hid', () => {
    const S = {}
    expect(kindsShown(S, 'strength')).toEqual(['gym', 'wod', 'hyrox'])
    S.strengthTabs = withTab(S, 'strength', 'hyrox', { by: -2 })
    S.strengthTabs = withTab(S, 'strength', 'wod', { hide: true })
    expect(kindsShown(S, 'strength')).toEqual(['hyrox', 'gym'])
    expect(tabsOf(S, 'strength').map(x => x.hidden)).toEqual([false, false, true])
  })
  it('takes a watch workout named Hyrox in as Hyrox', () => {
    const now = Date.parse('2026-12-10T12:00:00Z')
    const a = activityFromHealth({ sport: 'strength', title: 'HYROX sim', start: now - 3600e3, end: now - 60e3, id: 'x' }, { workouts: [] }, 'hc', now)
    expect(a).toMatchObject({ sport: 'hyrox', min: 59 })
  })
})
