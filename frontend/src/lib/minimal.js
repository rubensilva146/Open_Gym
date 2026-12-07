// Minimal look (this copy of openGym): neutral colours, plain grey icon tiles and no seasonal
// decoration (no Christmas, Halloween or year-in-review cards). On unless switched off in
// Settings → Look & Home, so `S.minimal` is only ever stored as false.
//
// While it is on the accent is 'mono' (lib/format.js ACCENTS, index.css): near-white on the dark
// theme, near-black on the light one. The accent picked in Settings is kept and comes back when
// the look is switched off.

export const MINIMAL_ACCENT = 'mono'

/** Whether the minimal look is on. */
export const minimalOn = S => S?.minimal !== false
