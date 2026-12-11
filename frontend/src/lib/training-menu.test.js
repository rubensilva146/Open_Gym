import { describe, it, expect } from 'vitest'
import {
  kindOfRoutine, routinesOf, readPlanItem, planItemsOf, withPlanItem, withRoutineKind, dayPlanOf,
  withPlanDone, planDone, activityFor, buildPlanNotifications, sectionOfKind, ALL_PLAN_IDS, PLAN_ID_BASE,
} from './training-menu.js'
import { STAMPED_MAPS } from './sync-merge.js'
import { STAMPED_MAPS as API_MAPS } from '../../../api/sync-stamps.js'

// 2026-12-07 is a Monday.
const MON = '2026-12-07', TUE = '2026-12-08'
const base = extra => ({ routines: [], workouts: [], week: {}, dayPlan: {}, ...extra })

describe('training menu', () => {
  it('syncs its three maps as stamped maps, on both sides', () => {
    for (const f of ['trainingPlan', 'trainingDone', 'routineKinds']) {
      expect(STAMPED_MAPS).toContain(f)
      expect(API_MAPS).toContain(f)
    }
  })

  it('puts each kind in its section', () => {
    expect(sectionOfKind('hyrox')).toBe('strength')
    expect(sectionOfKind('swim')).toBe('cardio')
    expect(sectionOfKind('mobility')).toBe('stretch')
    expect(sectionOfKind('nope')).toBe(null)
  })

  it('guesses a routine’s kind from its name, and a chosen kind wins', () => {
    const S = base({ routines: [{ id: 'a', name: 'Hyrox simulation', ex: [] }, { id: 'b', name: 'Peito', ex: [] }, { id: 'c', name: 'Alongamentos', ex: [] }] })
    expect(kindOfRoutine(S, S.routines[0])).toBe('hyrox')
    expect(kindOfRoutine(S, S.routines[1])).toBe('gym')
    expect(kindOfRoutine(S, S.routines[2])).toBe('stretching')
    S.routineKinds = withRoutineKind({}, 'b', 'crossfit', 1)
    // Weighty: CrossFit, HIIT and functional are one division with WOD now.
    expect(kindOfRoutine(S, S.routines[1])).toBe('wod')
    expect(routinesOf(S, 'strength').map(r => r.id)).toEqual(['a', 'b'])
    expect(routinesOf(S, 'stretch').map(r => r.id)).toEqual(['c'])
    expect(routinesOf(S, 'strength', 'hyrox').map(r => r.id)).toEqual(['a'])
  })

  it('reads plan items back and drops broken ones', () => {
    expect(readPlanItem({ kind: 'bad' })).toBe(null)
    expect(readPlanItem({ kind: 'run', time: '25:00', days: [1, 1, 9, 3], min: 30, remind: true, order: 2 }))
      .toEqual({ kind: 'run', days: [1, 3], min: 30, remind: true, order: 2 })
    const map = withPlanItem(withPlanItem({}, 'x', { kind: 'run', time: '18:00' }, 1), 'x', null, 2)
    expect(map.x).toEqual({ _ts: 2 })
    expect(planItemsOf({ trainingPlan: map })).toEqual([])
  })

  it('lays out a day: plan items by time, then the week plan’s routines', () => {
    const S = base({
      routines: [{ id: 'r1', name: 'Peito', ex: [] }, { id: 'r2', name: 'Costas', ex: [] }],
      week: { 1: ['r2'] },
      trainingPlan: {
        a: { kind: 'run', time: '19:00', days: [1], min: 30, _ts: 1 },
        b: { kind: 'gym', routineId: 'r1', time: '07:30', _ts: 1 },
        c: { kind: 'yoga', time: '21:00', days: [2], _ts: 1 },
      },
    })
    const mon = dayPlanOf(S, MON)
    expect(mon.map(x => x.key)).toEqual(['p:b', 'p:a', 'w:r2'])
    expect(mon[0]).toMatchObject({ at: 450, name: 'Peito', section: 'strength', done: false })
    expect(mon[2]).toMatchObject({ at: null, fromWeek: true, name: 'Costas' })
    expect(dayPlanOf(S, TUE).map(x => x.key)).toEqual(['p:b', 'p:c'])
    // A workout of the routine logged that day ticks it off; a cardio item is ticked by hand.
    S.workouts = [{ id: 'w', d: MON, routineIds: ['r1'] }]
    S.trainingDone = withPlanDone({}, MON, 'a', true, 1)
    expect(dayPlanOf(S, MON).filter(x => x.done).map(x => x.key)).toEqual(['p:b', 'p:a'])
    expect(planDone(S, TUE, 'a')).toBe(false)
  })

  it('turns a cardio item into the activity it is logged as', () => {
    expect(activityFor({ kind: 'walk', min: 40, km: 4 }, MON)).toMatchObject({ d: MON, sport: 'hike', min: 40, km: 4, title: 'Walking', src: 'manual' })
    expect(activityFor({ kind: 'mobility', title: 'Ancas' }, MON)).toMatchObject({ sport: 'yoga', min: 30, title: 'Ancas' })
  })

  it('reminds only of timed items asked for, not done and not past', () => {
    const S = base({
      routines: [{ id: 'r1', name: 'Peito', ex: [] }],
      trainingPlan: {
        a: { kind: 'gym', routineId: 'r1', time: '18:00', remind: true, _ts: 1 },
        b: { kind: 'run', time: '07:00', remind: true, _ts: 1 },
        c: { kind: 'swim', time: '20:00', _ts: 1 },
      },
    })
    const now = new Date(2026, 11, 7, 12, 0)
    const n = buildPlanNotifications(S, now)
    expect(n.map(x => x.body)).toEqual(['Peito, at 18:00', 'Running, at 07:00', 'Peito, at 18:00'])
    expect(n.every(x => x.extra.route === '/train/today' && x.schedule.at > now)).toBe(true)
    expect(new Set(n.map(x => x.id)).size).toBe(n.length)
    for (const x of n) expect(ALL_PLAN_IDS.some(o => o.id === x.id)).toBe(true)
    expect(n[0].id).toBe(PLAN_ID_BASE + 1) // slot 0 is the 07:00 run, already past
    S.workouts = [{ id: 'w', d: MON, routineIds: ['r1'] }]
    expect(buildPlanNotifications(S, now).map(x => x.body)).toEqual(['Running, at 07:00', 'Peito, at 18:00'])
  })
})

describe('stretching library', () => {
  it('lists only catalogue stretches, by body part and search', async () => {
    const { CATALOGUE } = await import('./exercises.js')
    const { stretchesOf, stretchParts } = await import('./training-menu.js')
    const all = stretchesOf(CATALOGUE)
    expect(all.length).toBeGreaterThan(300)
    expect(all.every(e => e.cat === 'stretching')).toBe(true)
    const parts = stretchParts(CATALOGUE)
    expect(parts.length).toBeGreaterThan(3)
    const one = stretchesOf(CATALOGUE, { bp: parts[0] })
    expect(one.length).toBeGreaterThan(0)
    expect(one.every(e => e.bp === parts[0])).toBe(true)
    expect(stretchesOf(CATALOGUE, { match: () => false })).toEqual([])
  })
})
