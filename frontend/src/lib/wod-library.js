// Ready-made sessions for the timer (docs/WEIGHTY_ROADMAP.md, phase 3, idea 2): WODs, Hyrox drills
// and cardio intervals, each a timer config (lib/wod-timer.js) and a line of what to do.
// The names and descriptions are English keys, translated where they are shown.

export const LIBRARY = [
  // WODs
  { id: 'tabata', tag: 'wod', name: 'Classic Tabata', desc: '20 seconds as hard as you can, 10 seconds rest, 8 times. Pick one move: squats, burpees or a bike sprint.', cfg: { mode: 'tabata', work: 20, rest: 10, rounds: 8 } },
  { id: 'emom3', tag: 'wod', name: 'EMOM 15, three moves', desc: 'Minute 1: 12 kettlebell swings. Minute 2: 10 push-ups. Minute 3: 15 air squats. Five times through.', cfg: { mode: 'emom', every: 60, count: 15 } },
  { id: 'amrap20', tag: 'wod', name: 'AMRAP 20, body weight', desc: '5 pull-ups, 10 push-ups, 15 air squats. As many rounds as you can in 20 minutes.', cfg: { mode: 'amrap', cap: 1200 } },
  { id: 'ladder', tag: 'wod', name: 'For time: 50 to 10', desc: '50, 40, 30, 20 and 10 reps of sit-ups and air squats. Time cap 25 minutes.', cfg: { mode: 'fortime', cap: 1500 } },
  { id: 'runburpee', tag: 'wod', name: 'For time: run and burpees', desc: '5 rounds of 400 m running and 15 burpees. Time cap 30 minutes.', cfg: { mode: 'fortime', cap: 1800 } },
  { id: 'emom10', tag: 'wod', name: 'EMOM 10, one barbell', desc: 'Every minute: 3 cleans and 3 front squats at a weight you can move fast.', cfg: { mode: 'emom', every: 60, count: 10 } },
  // Hyrox
  { id: 'hyrox', tag: 'hyrox', name: 'Hyrox simulation', desc: '8 × 1 km running, each followed by a station. Tap at the end of each part for your splits.', race: true },
  { id: 'hxemom', tag: 'hyrox', name: 'Hyrox stations EMOM', desc: 'Rotate every minute: 250 m ski, 250 m row, 20 wall balls, 10 burpee broad jumps, 20 m sled push, 30 m farmers carry.', cfg: { mode: 'emom', every: 60, count: 24 } },
  { id: 'hxcomp', tag: 'hyrox', name: 'Compromised running', desc: '4 rounds of 1 km running, 25 wall balls and 20 sandbag lunges. Time cap 40 minutes.', cfg: { mode: 'fortime', cap: 2400 } },
  { id: 'hxhalf', tag: 'hyrox', name: 'Half Hyrox', desc: '4 × 1 km running, each followed by a station: ski, sled push, row, wall balls. Half the distances.', cfg: { mode: 'fortime', cap: 3000 } },
  // Cardio intervals
  { id: 'run400', tag: 'cardio', name: 'Run 8 × 400 m', desc: 'About 2 minutes fast, 90 seconds easy, 8 times, between an easy warm-up and cool-down.', cfg: { mode: 'intervals', warm: 10, work: 120, rest: 90, rounds: 8, cool: 5 }, sport: 'run' },
  { id: 'run1k', tag: 'cardio', name: 'Run 5 × 1 km', desc: 'About 5 minutes at 10 km race pace, 2 minutes easy, 5 times.', cfg: { mode: 'intervals', warm: 10, work: 300, rest: 120, rounds: 5, cool: 5 }, sport: 'run' },
  { id: 'row500', tag: 'cardio', name: 'Row 6 × 500 m', desc: 'About 2 minutes hard, 1 minute easy, 6 times.', cfg: { mode: 'intervals', warm: 5, work: 120, rest: 60, rounds: 6, cool: 5 }, sport: 'row' },
  { id: 'stairs', tag: 'cardio', name: 'Stairs or step intervals', desc: '1 minute climbing fast, 1 minute slow, 10 times. A stair machine, a step or real stairs.', cfg: { mode: 'intervals', warm: 5, work: 60, rest: 60, rounds: 10, cool: 3 }, sport: 'stairs' },
  { id: 'rope', tag: 'cardio', name: 'Jump rope 10 × 1 minute', desc: '1 minute skipping, 30 seconds rest, 10 times. Try double-unders in the last rounds.', cfg: { mode: 'intervals', warm: 3, work: 60, rest: 30, rounds: 10, cool: 2 }, sport: 'rope' },
  { id: 'bike', tag: 'cardio', name: 'Bike sprints 10 × 30 s', desc: '30 seconds all out, 90 seconds easy pedalling, 10 times.', cfg: { mode: 'intervals', warm: 8, work: 30, rest: 90, rounds: 10, cool: 5 }, sport: 'ride' },
]

export const LIBRARY_TAGS = ['wod', 'hyrox', 'cardio']
export const TAG_LABEL = { wod: 'WOD', hyrox: 'Hyrox', cardio: 'Cardio intervals' }
export const libraryItem = id => LIBRARY.find(x => x.id === id) || null
