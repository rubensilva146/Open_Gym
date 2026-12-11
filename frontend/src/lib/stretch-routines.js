// Weighty: the ready-made stretching routines "New workout" offers on the Stretching page. Holds
// in seconds, as the starter plans write a timed exercise ([id, sets, seconds, 'time'],
// lib/starter.js starterEntry). Catalogue stretches only (category "stretching").
import { uid } from './format.js'
import { starterEntry } from './starter.js'

export const STRETCH_ROUTINES = [
  { id: 'after', name: 'After training', desc: 'Ten minutes for what you just trained.', glyph: 'stretch',
    ex: [['1511', 2, 30], ['1059', 2, 30], ['1056', 2, 30], ['1780', 2, 30], ['1801', 2, 30], ['1398', 2, 30]] },
  { id: 'morning', name: 'Morning wake-up', desc: 'Five to ten minutes of easy mobility.', glyph: 'sun',
    ex: [['1051', 1, 40], ['0945', 1, 40], ['1403', 1, 30], ['1983', 1, 30], ['4930', 1, 30], ['6560', 1, 40]] },
  { id: 'back', name: 'Back and posture', desc: 'For a day spent sitting.', glyph: 'person',
    ex: [['1051', 2, 30], ['0945', 2, 40], ['1780', 2, 30], ['1801', 2, 30], ['1839', 2, 20], ['1810', 2, 30]] },
  { id: 'legs', name: 'Legs and hips', desc: 'Hamstrings, hip flexors and glutes.', glyph: 'legs',
    ex: [['6761', 2, 40], ['1949', 2, 30], ['1511', 2, 30], ['1059', 2, 30], ['1056', 2, 30], ['6560', 2, 40], ['1398', 2, 30]] },
]

/** A fresh routine (new id) from one of them, named in `name` (the caller translates). */
export function stretchRoutine(id, name) {
  const r = STRETCH_ROUTINES.find(x => x.id === id)
  if (!r) return null
  return { id: uid(), name, emoji: r.glyph, ex: r.ex.map(([ex, sets, sec]) => starterEntry([ex, sets, sec, 'time'])) }
}
