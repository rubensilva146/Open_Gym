// Weighty: the music playing on the phone, in the workout screen (components/MusicBar.jsx).
// Android only (MusicPlugin.java). The buttons work with no permission; the song's name needs
// Notification access, which the user turns on in Android's own settings.
import { MOBILE, nativePlatform } from './mobile.js'

// Inside an object: a Capacitor plugin proxy answers `then`, so a promise resolved with the bare
// proxy never settles (lib/web-update.js, the Coach hang #42).
let pluginP = null
const plugin = () => pluginP || (pluginP = (async () => {
  if (!MOBILE) return null
  if (await nativePlatform() !== 'android') return null
  const { registerPlugin } = await import('@capacitor/core')
  return { Music: registerPlugin('Music') }
})().catch(() => null))

/** Whether this phone can show the bar at all. */
export async function musicAvailable() { return !!(await plugin()) }

/** { access, title, artist, app, playing }, or null where there is no plugin. */
export async function musicState() {
  const p = await plugin()
  if (!p) return null
  try { return readState(await p.Music.state()) } catch { return null }
}

/** 'toggle' | 'next' | 'prev'. */
export async function musicControl(action) {
  const p = await plugin()
  if (!p) return false
  try { await p.Music.control({ action }); return true } catch { return false }
}

export async function openMusicAccess() {
  const p = await plugin()
  if (p) await p.Music.openAccess().catch(() => {})
}

const str = v => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** The plugin's answer, cleaned: strings or null, booleans. */
export function readState(r) {
  return {
    access: r?.access === true,
    title: str(r?.title),
    artist: str(r?.artist),
    app: str(r?.app),
    playing: r?.playing === true,
  }
}

/** What the bar's line says: "Song · Artist", the app's name, or null for nothing known. */
export function musicLine(st) {
  if (!st) return null
  if (st.title) return st.artist ? `${st.title} · ${st.artist}` : st.title
  return st.app || null
}

export function _resetMusic() { pluginP = null }
