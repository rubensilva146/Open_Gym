// Lock the app with the fingerprint, Face ID or the phone's PIN (Settings → Privacy, phone app
// only). Off by default. When on, opening the app, or coming back to it after `after` minutes
// away, covers it until the phone's owner unlocks (components/AppLock.jsx, lib/device-auth.js).
//
// It is this phone's choice, not the profile's: kept in localStorage, never synced, so turning it
// on for one phone does not lock a tablet or the web. The lock hides the screen; the data on the
// phone is the phone's own screen lock's to protect.

export const LOCK_KEY = 'weighty_lock'
export const LOCK_AFTER = [0, 1, 5, 15]

/** The setting read back: { on, after, photos } (after in minutes, 0 = every time; photos: the
 *  progress photos ask to unlock each time they open, with or without the app lock). */
export function readLock(raw) {
  let v = raw
  if (typeof raw === 'string') { try { v = JSON.parse(raw) } catch { v = null } }
  const after = Number(v?.after)
  return { on: v?.on === true, after: LOCK_AFTER.includes(after) ? after : 1, photos: v?.photos === true }
}

export function loadLock() {
  try { return readLock(localStorage.getItem(LOCK_KEY)) } catch { return readLock(null) }
}

export function saveLock(v) {
  const clean = readLock(v)
  try { localStorage.setItem(LOCK_KEY, JSON.stringify(clean)) } catch { /* private mode: stays off */ }
  return clean
}

/** Whether coming back at `now`, having left at `leftAt` (ms, or null), asks to unlock. */
export function lockOnReturn(lock, leftAt, now = Date.now()) {
  if (!lock?.on) return false
  if (!(leftAt > 0)) return true
  return now - leftAt >= lock.after * 60000
}
