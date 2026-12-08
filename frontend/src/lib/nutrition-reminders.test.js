import { describe, expect, it } from 'vitest'
import { remindersOf, waterTimes, agendaOn, buildNutritionNotifications, plannedOn, ALL_NUTRITION_IDS, WATER_ID_BASE, SUPP_ID_BASE, PROTEIN_ID_BASE, MEALTIME_ID_BASE } from './nutrition-reminders.js'
import { readSupp, supplementsOf } from './nutrition.js'

// Monday 7 December 2026, 09:30 local time.
const now = new Date(2026, 11, 7, 9, 30)
const S = {
  nutritionGoals: { water: 2000 },
  nutritionReminders: { water: { on: true, from: '08:00', to: '20:00', every: 180 }, supps: { on: true } },
  supplements: {
    c: { name: 'Creatina', dose: '5 g', time: '18:00', _ts: 1 },
    d: { name: 'Vitamina D', time: '08:00', days: [1, 3, 5], _ts: 1 },
    o: { name: 'Ómega 3', time: '18:00', _ts: 1 },
    z: { name: 'Zinco', _ts: 1 },
  },
}

describe('nutrition reminders', () => {
  it('reads the settings with defaults, and never ends before it starts', () => {
    expect(remindersOf({})).toEqual({ water: { on: false, from: '08:00', to: '22:00', every: 120 }, supps: { on: false }, protein: { on: false, at: '19:00' }, meals: { on: false } })
    expect(remindersOf({ nutritionReminders: { water: { from: '21:00', to: '07:00', every: 7 } } }).water).toMatchObject({ from: '21:00', to: '22:00', every: 120 })
    expect(waterTimes(S)).toEqual([480, 660, 840, 1020, 1200])
  })

  it('keeps a supplement’s time and weekdays', () => {
    expect(readSupp({ name: 'x', time: '7:00', days: [9, 1, 1] })).toMatchObject({ days: [1] })
    expect(readSupp({ name: 'x', time: '07:00' }).time).toBe('07:00')
    expect(plannedOn(supplementsOf(S).find(s => s.id === 'd'), '2026-12-07')).toBe(true)
    expect(plannedOn(supplementsOf(S).find(s => s.id === 'd'), '2026-12-08')).toBe(false)
  })

  it('lists the day in time order, untimed supplements last', () => {
    const agenda = agendaOn({ ...S, water: { '2026-12-07': { ml: 800, _ts: 1 } } }, '2026-12-07')
    expect(agenda.map(a => [a.at, a.kind, a.name || '', a.done])).toEqual([
      [480, 'supp', 'Vitamina D', false], [480, 'water', '', true], [660, 'water', '', true], [840, 'water', '', false],
      [1020, 'water', '', false], [1080, 'supp', 'Creatina', false], [1080, 'supp', 'Ómega 3', false], [1200, 'water', '', false],
      [null, 'supp', 'Zinco', false],
    ])
  })

  it('queues what is still ahead today and tomorrow, one alert per supplement time', () => {
    const list = buildNutritionNotifications(S, now)
    const at = n => n.schedule.at.getDate() + ' ' + n.schedule.at.getHours() + ':' + String(n.schedule.at.getMinutes()).padStart(2, '0')
    expect(list.map(n => [n.id >= SUPP_ID_BASE ? 'supp' : 'water', at(n)])).toEqual([
      ['water', '7 11:00'], ['water', '7 14:00'], ['water', '7 17:00'], ['water', '7 20:00'],
      ['supp', '7 18:00'],
      ['water', '8 8:00'], ['water', '8 11:00'], ['water', '8 14:00'], ['water', '8 17:00'], ['water', '8 20:00'],
      ['supp', '8 18:00'],
    ])
    expect(list.find(n => n.id >= SUPP_ID_BASE).body).toBe('Time for: Creatina (5 g), Ómega 3')
    expect(list.every(n => n.extra.route === '/nutrition')).toBe(true)
    const ids = new Set(ALL_NUTRITION_IDS.map(x => x.id))
    expect(list.every(n => ids.has(n.id))).toBe(true)
    expect(Math.max(...ALL_NUTRITION_IDS.filter(x => x.id < SUPP_ID_BASE).map(x => x.id))).toBeLessThan(SUPP_ID_BASE)
    expect(WATER_ID_BASE).toBe(5000)
  })

  it('stops once the goal is reached or the supplement is ticked off, and when switched off', () => {
    const done = { ...S, water: { '2026-12-07': { ml: 2000, _ts: 1 } }, suppLog: { '2026-12-07:c': { d: '2026-12-07', s: 'c', _ts: 1 } } }
    const today = buildNutritionNotifications(done, now).filter(n => n.schedule.at.getDate() === 7)
    expect(today.map(n => n.body)).toEqual(['Time for: Ómega 3'])
    expect(buildNutritionNotifications({ ...S, nutritionReminders: {} }, now)).toEqual([])
  })
})

describe('protein and training meal reminders', () => {
  const P = {
    routines: [], week: {}, dayPlan: {},
    nutritionGoals: { p: 150 },
    nutritionReminders: { protein: { on: true, at: '19:00' }, meals: { on: true } },
    trainingPlan: { p1: { kind: 'gym', days: [0, 1, 2, 3, 4, 5, 6], time: '18:00', title: 'Legs', _ts: 1 } },
    foodLog: { a: { d: '2026-12-07', meal: 'lunch', name: 'Chicken', unit: 'g', amount: 200, per: { kcal: 165, p: 31, c: 0, f: 3.6 }, at: 1, _ts: 1 } },
  }
  it('says how much protein is left, and eats around a timed workout', () => {
    const list = buildNutritionNotifications(P, now)
    const protein = list.filter(n => n.id >= PROTEIN_ID_BASE && n.id < MEALTIME_ID_BASE)
    expect(protein[0].body).toBe('88 g of protein still to go today.')
    expect(protein[0].schedule.at.getHours()).toBe(19)
    const meals = list.filter(n => n.id >= MEALTIME_ID_BASE)
    expect(meals.map(n => n.schedule.at.getHours() * 60 + n.schedule.at.getMinutes()).slice(0, 2)).toEqual([17 * 60, 19 * 60 + 30])
    expect(meals[0].body).toBe('Legs at 18:00. A meal or a snack now gives you the energy.')
    for (const n of list) expect(ALL_NUTRITION_IDS.some(x => x.id === n.id)).toBe(true)
  })
  it('shows them on the agenda', () => {
    const kinds = agendaOn(P, '2026-12-07').map(x => x.kind)
    expect(kinds).toEqual(['pre', 'protein', 'post'])
    expect(agendaOn(P, '2026-12-07').find(x => x.kind === 'protein')).toMatchObject({ left: 88, done: false })
  })
})
