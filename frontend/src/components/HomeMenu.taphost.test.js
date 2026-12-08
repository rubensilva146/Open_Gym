import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// A card whose CardHead has `open` stretches its title button over the card (.tap-main::after).
// Without `tap-host` on the card that layer covered the whole page above it, and taps on the
// streak question under Today opened Today instead (Weighty, December 2026).
const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'HomeMenu.jsx'), 'utf8')

describe('Home menu cards', () => {
  it('every card with an open head is its own tap host', () => {
    const cards = src.split('<div className="card').slice(1)
    const opening = cards.filter(c => /open=\{\{/.test(c.split('</div>')[0]))
    expect(opening.length).toBeGreaterThan(0)
    for (const c of opening) expect(c.slice(0, 60)).toMatch(/tap-host/)
  })
  it('the Today card is one', () => {
    expect(src).toMatch(/className="card tap-host hmenu-today"/)
  })
})
