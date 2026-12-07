import { describe, expect, it } from 'vitest'
import { cleanWod, segmentsOf, totalOf, roundsOf, stateAt, cuesBetween, clockText, PREP } from './wod-timer.js'

describe('the WOD timer', () => {
  it('cleans a config, with defaults and limits', () => {
    expect(cleanWod({})).toEqual({ mode: 'emom', every: 60, count: 10 })
    expect(cleanWod({ mode: 'tabata' })).toEqual({ mode: 'tabata', work: 20, rest: 10, rounds: 8 })
    expect(cleanWod({ mode: 'amrap', cap: 5 })).toEqual({ mode: 'amrap', cap: 60 })
    expect(cleanWod({ mode: 'fortime', cap: 'x' })).toEqual({ mode: 'fortime', cap: 720 })
  })

  it('lays out Tabata as work and rest, with no rest after the last round', () => {
    const segs = segmentsOf({ mode: 'tabata', work: 20, rest: 10, rounds: 8 })
    expect(segs[0]).toEqual({ kind: 'prep', sec: PREP, round: 0 })
    expect(segs.filter(s => s.kind === 'work')).toHaveLength(8)
    expect(segs.filter(s => s.kind === 'rest')).toHaveLength(7)
    expect(totalOf({ mode: 'tabata' })).toBe(PREP + 8 * 20 + 7 * 10)
    expect(roundsOf({ mode: 'tabata' })).toBe(8)
  })

  it('knows where an EMOM stands at any moment, after the get-ready', () => {
    const cfg = { mode: 'emom', every: 60, count: 3 }
    expect(stateAt(cfg, 0)).toMatchObject({ kind: 'prep', left: 10, done: false })
    expect(stateAt(cfg, 10_000)).toMatchObject({ kind: 'work', round: 1, left: 60 })
    expect(stateAt(cfg, 10_000 + 60_000 + 59_200)).toMatchObject({ kind: 'work', round: 2, left: 1 })
    expect(stateAt(cfg, 10_000 + 125_000)).toMatchObject({ kind: 'work', round: 3, left: 55, elapsed: 125 })
    expect(stateAt(cfg, 10_000 + 180_000)).toMatchObject({ kind: 'done', done: true, elapsed: 180 })
  })

  it('counts For Time up from the end of the get-ready, to its cap', () => {
    const cfg = { mode: 'fortime', cap: 600 }
    expect(stateAt(cfg, 10_000 + 95_500)).toMatchObject({ kind: 'work', elapsed: 95.5 })
    expect(stateAt(cfg, 10_000 + 600_000).done).toBe(true)
  })

  it('beeps the last three seconds and each change, once, however long the tick', () => {
    const cfg = { mode: 'tabata', work: 20, rest: 10, rounds: 2 }
    // get-ready: 7, 8, 9 s count, 10 s go
    expect(cuesBetween(cfg, 6_500, 10_000)).toEqual(['count', 'count', 'count', 'go'])
    // end of the first work: rest
    expect(cuesBetween(cfg, 29_500, 30_000)).toEqual(['rest'])
    // a locked phone that wakes after the whole run hears it all at once, in order
    const all = cuesBetween(cfg, 0, totalOf(cfg) * 1000)
    expect(all.filter(c => c === 'go')).toHaveLength(2)
    expect(all.filter(c => c === 'rest')).toHaveLength(1)
    expect(all.at(-1)).toBe('end')
    // nothing twice: two halves add up to the whole
    expect([...cuesBetween(cfg, 0, 25_000), ...cuesBetween(cfg, 25_000, 60_000)]).toEqual(all)
    expect(cuesBetween(cfg, 5_000, 5_000)).toEqual([])
  })

  it('shows the clock as minutes and seconds', () => {
    expect(clockText(75)).toBe('1:15')
    expect(clockText(5)).toBe('0:05')
    expect(clockText(3725)).toBe('1:02:05')
    expect(clockText(-3)).toBe('0:00')
  })
})
