import { useEffect, useRef, useState } from 'react'
import { useUI } from '../store/useUI.js'
import { t, useLang } from '../lib/i18n.js'
import { MOBILE } from '../lib/mobile.js'
import { platformNow } from '../lib/platform-now.js'
import { confirmDeviceOwner, deviceLock } from '../lib/device-auth.js'
import { LOCK_AFTER, loadLock, saveLock, lockOnReturn } from '../lib/app-lock.js'
import { Row, Section, Segmented, Switch, Button } from './ui.jsx'
import Icon from './Icon.jsx'

// The app lock (lib/app-lock.js): a cover over the whole app until the fingerprint, Face ID or
// the phone's PIN says it is the owner (lib/device-auth.js, the DeviceAuth plugin). Phone app only.

const toast = m => useUI.getState().toast(m)

/** Mounted once in App: covers the app on start and on coming back, when the lock is on. */
export function AppLockGate() {
  useLang()
  const [locked, setLocked] = useState(() => MOBILE && loadLock().on)
  const left = useRef(null)
  const asking = useRef(false)
  // The phone's own prompt can hide the page for a moment: that is not leaving the app.
  const unlockedAt = useRef(0)
  const unlock = async () => {
    if (asking.current) return
    asking.current = true
    const r = await confirmDeviceOwner(t('Unlock Weighty'))
    asking.current = false
    left.current = null
    unlockedAt.current = Date.now()
    if (r === 'ok') setLocked(false)
    // No screen lock on the phone any more: nothing to ask with, so the lock lets go.
    else if (r === 'none') { setLocked(false); toast(t('This phone has no screen lock, so the app lock is off.')) }
  }
  useEffect(() => {
    if (!MOBILE) return
    const onVis = () => {
      if (asking.current || Date.now() - unlockedAt.current < 3000) return
      if (document.visibilityState === 'hidden') { left.current = Date.now(); return }
      if (lockOnReturn(loadLock(), left.current)) setLocked(true)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])
  useEffect(() => { if (locked) unlock() }, [locked])
  if (!locked) return null
  return <div className="app-lock" role="dialog" aria-modal="true" aria-label={t('Weighty is locked')}>
    <Icon name="lock" />
    <div className="app-lock-t">{t('Weighty is locked')}</div>
    <Button variant="primary" icon="fingerprint" onClick={unlock}>{t('Unlock')}</Button>
  </div>
}

/**
 * Wraps the progress photos: with the photo lock on, nothing shows until the phone's owner
 * unlocks, every time the screen opens. Back leaves without showing anything.
 */
export function PhotoLockGate({ children, onBack }) {
  useLang()
  const [open, setOpen] = useState(() => !MOBILE || !loadLock().photos)
  const asking = useRef(false)
  const unlock = async () => {
    if (asking.current) return
    asking.current = true
    const r = await confirmDeviceOwner(t('Unlock progress photos'))
    asking.current = false
    if (r === 'ok' || r === 'none') setOpen(true)
  }
  useEffect(() => { if (!open) unlock() }, [])
  if (open) return children
  return <div className="app-lock photo-lock" role="dialog" aria-label={t('Progress photos are locked')}>
    <Icon name="lock" />
    <div className="app-lock-t">{t('Progress photos are locked')}</div>
    <Button variant="primary" icon="fingerprint" onClick={unlock}>{t('Unlock')}</Button>
    {onBack && <Button variant="ghost" onClick={onBack}>{t('Back')}</Button>}
  </div>
}

/** Settings → Data: the lock, and where the lock-screen shortcut is. */
export function AppLockRows() {
  const [lock, setLock] = useState(loadLock)
  const toggle = async on => {
    if (on) {
      if (await deviceLock() === 'none') { toast(t('Set a screen lock on the phone first.')); return }
      if (await confirmDeviceOwner(t('Turn on the app lock')) !== 'ok') return
    }
    setLock(saveLock({ ...lock, on }))
  }
  // Turning the photo lock off asks too: otherwise anyone holding the phone could just switch it off.
  const togglePhotos = async photos => {
    if (await deviceLock() === 'none') { toast(t('Set a screen lock on the phone first.')); return }
    if (await confirmDeviceOwner(t('Lock progress photos')) !== 'ok') return
    setLock(saveLock({ ...loadLock(), photos }))
  }
  return <Section title={t('This phone')} footer={lock.on ? t('Your data stays on the phone as before; the lock only hides the app from someone holding it.') : null}>
    <Row icon="fingerprint" iconTint="var(--acc)" title={t('Lock with fingerprint')} subtitle={t('Face ID, fingerprint or the phone PIN to open the app')}>
      <Switch checked={lock.on} onChange={toggle} />
    </Row>
    {lock.on && <Row icon="lock" iconTint="var(--grey)" title={t('Lock after')}>
      <Segmented value={lock.after} onChange={v => setLock(saveLock({ ...lock, after: v }))}
        options={LOCK_AFTER.map(m => ({ value: m, label: m ? t('{0} min', m) : t('At once') }))} />
    </Row>}
    <Row icon="image" iconTint="var(--purple)" title={t('Lock progress photos')} subtitle={t('Asks for your fingerprint every time the photos open')}>
      <Switch checked={lock.photos} onChange={togglePhotos} />
    </Row>
    <Row icon="play" iconTint="var(--green)" title={t('Lock screen shortcut')} subtitle={t('Start a workout without unlocking first')} accessory="chevron" onClick={shortcutSheet} />
  </Section>
}

export const shortcutSheet = () => useUI.getState().openSheet(close => {
  const ios = platformNow() === 'ios'
  return <>
    <h3>{t('Lock screen shortcut')}</h3>
    {ios ? <ol className="muted" style={{ lineHeight: 1.6, paddingInlineStart: 20 }}>
      <li>{t('Touch and hold the Lock Screen, then tap Customise.')}</li>
      <li>{t('Tap one of the two buttons at the bottom and choose Weighty: Start workout.')}</li>
      <li>{t('For your next session at a glance, add the Weighty widget under the clock.')}</li>
    </ol> : <ol className="muted" style={{ lineHeight: 1.6, paddingInlineStart: 20 }}>
      <li>{t('Swipe down twice from the top of the screen and tap the pencil.')}</li>
      <li>{t('Drag the Start workout tile into your quick settings.')}</li>
      <li>{t('From the lock screen, swipe down and tap it: the phone asks to unlock and the workout opens.')}</li>
    </ol>}
    <Button onClick={close}>{t('Done')}</Button>
  </>
})
