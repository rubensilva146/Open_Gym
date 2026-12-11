import { useEffect, useState } from 'react'
import { MOBILE } from '../lib/mobile.js'
import { loadHealth, onHealthChange } from '../lib/health-sync.js'

/**
 * Day `d` of the vitals this phone read from its health store (lib/vitals.js:
 * { sleepMin, rhr, hrv, steps, kcal }), or {} when it reads none. Kept on this phone only.
 */
export function useVitalsDay(d) {
  const [v, setV] = useState({})
  useEffect(() => {
    if (!MOBILE) return
    let gone = false
    const read = f => { if (!gone) setV((f?.readVitals && f?.vitals?.days?.[d]) || {}) }
    loadHealth().then(read).catch(() => {})
    const off = onHealthChange(read)
    return () => { gone = true; off() }
  }, [d])
  return v
}
