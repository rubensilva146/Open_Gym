import { describe, it, expect } from 'vitest'
import { scaleSnapshot, scaleCompOf, leanKgOf, scaleChange, bodyPoints, LEAN_FRESH_DAYS } from './scale.js'
import { goalsForMode, goalsOf, leanMaint } from './nutrition.js'

const H = 3600e3, D = 24 * H
const T = Date.UTC(2026, 11, 12, 7)
const body = {
  fat: [{ t: T - 7 * D, v: 19.0 }, { t: T, v: 18.4 }],
  lean: [{ t: T - 7 * D + 1000, v: 63.8 }, { t: T + 2000, v: 64.1 }],
}

describe('scale', () => {
  it('pairs fat and lean of one weigh-in, newest and the one before', () => {
    const s = scaleSnapshot(body)
    expect(s).toEqual({ t: T + 2000, fat: 18.4, lean: 64.1, prev: { t: T - 7 * D + 1000, fat: 19, lean: 63.8 } })
    expect(scaleSnapshot({})).toBe(null)
    expect(scaleChange(s)).toEqual({ fat: -0.6, lean: 0.3 })
  })
  it('lean mass drives the goals only while fresh', () => {
    const S = { scaleComp: scaleSnapshot(body) }
    expect(leanKgOf(S, T)).toBe(64.1)
    expect(leanKgOf(S, T + (LEAN_FRESH_DAYS + 1) * D)).toBe(0)
    expect(scaleCompOf({ scaleComp: { t: 'x' } })).toBe(null)
  })
  it('protein and maintenance from lean mass', () => {
    const g = goalsForMode({ mode: 'cut', kg: 80, maint: 0, lean: 64 })
    expect(g.p).toBe(Math.round(64 * 2.7))
    expect(g.kcal).toBe(Math.round(leanMaint(64) * 0.85 / 10) * 10)
    // Without lean, as before.
    expect(goalsForMode({ mode: 'cut', kg: 80, maint: 2600 }).p).toBe(176)
  })
  it('goals that follow the scale move with the lean mass', () => {
    const now = Date.now()
    const S = { unit: 'kg', bodyweight: [{ d: '2026-12-12', w: 80 }], scaleComp: { t: now, fat: 18, lean: 66, prev: null },
      nutritionMode: { mode: 'maintain', maint: 0, kg: 80, auto: true, lean: true, leanKg: 64 } }
    expect(goalsOf(S).p).toBe(Math.round(66 * 2.2))
  })
  it('gives chart points for the last days', () => {
    expect(bodyPoints(body, 'fat', 3, T + 10)).toEqual([{ t: T, y: 18.4 }])
  })
})
