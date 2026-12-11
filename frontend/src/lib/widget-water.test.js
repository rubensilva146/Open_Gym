// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { applyWidgetEvents, _resetWidgetActions } from './widget-logger.js'
import { buildWidgetSnapshot, WIDGET_KINDS } from './widgets.js'
import { waterOn } from './nutrition.js'

describe('widget water', () => {
  beforeEach(() => { localStorage.clear(); _resetWidgetActions() })

  it('a glass tapped on the widget lands on its day, once', () => {
    let S = { water: { '2026-12-11': { ml: 500, _ts: 1 } } }
    const st = () => ({ S, update: fn => { const n = structuredClone(S); fn(n); S = n } })
    const ev = { id: 'w1', type: 'water', d: '2026-12-11', ml: 250, at: 2 }
    expect(applyWidgetEvents([ev], st)).toEqual(['w1'])
    expect(waterOn(S, '2026-12-11')).toBe(750)
    applyWidgetEvents([ev], st)
    expect(waterOn(S, '2026-12-11')).toBe(750)
    applyWidgetEvents([{ id: 'w2', type: 'water', d: 'bad', ml: 250 }], st)
    expect(waterOn(S, '2026-12-11')).toBe(750)
  })

  it('the snapshot carries today’s water and the first water button', () => {
    expect(WIDGET_KINDS).toContain('water')
    const snap = buildWidgetSnapshot({ water: { '2026-12-11': { ml: 1200, _ts: 1 } }, waterSteps: [330, 500] }, { today: '2026-12-11' })
    expect(snap.water).toMatchObject({ d: '2026-12-11', ml: 1200, step: 330 })
    expect(snap.water.goal).toBeGreaterThan(0)
  })
})
