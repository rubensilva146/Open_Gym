import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, useLang } from '../lib/i18n.js'
import { todayISO, uid } from '../lib/format.js'
import { useWakeLock } from '../lib/wakelock.js'
import { clockText } from '../lib/wod-timer.js'
import { GPS_SPORTS, emptyTrack, addPoint, breakTrack, clockMs, paceText, speedKmh, splitsKm, runActivity } from '../lib/gps-run.js'
import { withActivity, SPORT_LABEL, SPORT_ICON } from '../lib/activities.js'
import { distText } from '../components/ActivitySheet.jsx'
import { confirmSheet } from '../sheets.jsx'
import RouteSketch from '../components/RouteSketch.jsx'
import Icon from '../components/Icon.jsx'
import { Button } from '../components/ui.jsx'
import './GpsRun.css'

// Run, walk or ride with the phone's GPS (lib/gps-run.js), from the Cardio folder. The position
// comes from navigator.geolocation, which the browser and the phone app both have; the screen
// stays on while recording, since a phone that sleeps stops sending positions to a page. A run in
// progress is kept on this device, so a reload or the app closing in the middle loses nothing.

const KEY = 'weighty_gps'
const update = fn => useStore.getState().update(fn)
const toast = m => useUI.getState().toast(m)

function loadRun() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (v && Array.isArray(v.track?.segs) && Array.isArray(v.laps) && GPS_SPORTS.includes(v.sport)) return v
  } catch { /* nothing kept */ }
  return null
}
const keepRun = v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY) } catch { /* private mode */ } }

const fresh = sport => ({ sport, status: 'idle', track: emptyTrack(), laps: [], startedAt: 0 })

export default function GpsRun() {
  useLang()
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const [run, setRunState] = useState(() => loadRun() || fresh('run'))
  const runRef = useRef(run)
  const setRun = fn => {
    const next = typeof fn === 'function' ? fn(runRef.current) : fn
    runRef.current = next
    setRunState(next)
    keepRun(next.status === 'idle' ? null : next)
  }
  const [fix, setFix] = useState(null)       // { acc } of the last position, or { error }
  const [now, setNow] = useState(Date.now())
  const recording = run.status === 'run'
  useWakeLock(run.status === 'run' || run.status === 'paused')

  // Positions arrive whenever the page is open, so the signal shows before Start.
  useEffect(() => {
    if (!('geolocation' in navigator)) { setFix({ error: 'none' }); return }
    const id = navigator.geolocation.watchPosition(pos => {
      const c = pos.coords
      setFix({ acc: Math.round(c.accuracy) })
      if (runRef.current.status !== 'run') return
      const p = { lat: c.latitude, lng: c.longitude, acc: c.accuracy, t: pos.timestamp || Date.now() }
      const track = addPoint(runRef.current.track, p, runRef.current.sport)
      if (track !== runRef.current.track) setRun(r => ({ ...r, track }))
    }, err => setFix({ error: err?.code === 1 ? 'denied' : 'lost' }), { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 })
    return () => navigator.geolocation.clearWatch(id)
  }, [])

  useEffect(() => {
    if (!recording) return
    const iv = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(iv)
  }, [recording])

  const ms = clockMs(run.laps, now)
  const sec = ms / 1000
  const km = run.track.m / 1000
  const ride = run.sport === 'ride'
  const splits = splitsKm(run.track)
  const back = () => nav('/train/cardio')

  const start = () => { const n = Date.now(); setNow(n); setRun(r => ({ ...r, status: 'run', startedAt: n, laps: [[n, null]] })) }
  const pause = () => { const n = Date.now(); setNow(n); setRun(r => ({ ...r, status: 'paused', laps: r.laps.map((l, i) => (i === r.laps.length - 1 ? [l[0], n] : l)), track: breakTrack(r.track) })) }
  const resume = () => { const n = Date.now(); setNow(n); setRun(r => ({ ...r, status: 'run', laps: [...r.laps, [n, null]] })) }
  const finish = () => { if (run.status === 'run') pause(); setRun(r => ({ ...r, status: 'done' })) }
  const discard = () => confirmSheet({
    title: t('Discard this recording?'), message: t('The route and the time are not saved.'), confirmText: t('Discard'), danger: true,
    onConfirm: () => { setRun(fresh(runRef.current.sport)); back() },
  })
  const save = () => {
    const r = runRef.current
    const a = runActivity({ sport: r.sport, track: r.track, ms: clockMs(r.laps), startedAt: r.startedAt, day: todayISO() })
    update(s => { s.activities = withActivity(s.activities, 'g' + uid(), a) })
    setRun(fresh(r.sport))
    toast(t('{0} logged. Your legs have opinions.', t(SPORT_LABEL[r.sport])))
    back()
  }

  const signal = fix?.error === 'denied' ? t('Location is off for this app. Allow it in the phone settings.')
    : fix?.error === 'none' ? t('This device has no location.')
    : fix?.error ? t('Looking for GPS…')
    : fix ? (fix.acc <= 15 ? t('GPS signal good (±{0} m)', fix.acc) : t('GPS signal weak (±{0} m)', fix.acc))
    : t('Looking for GPS…')
  const segs = run.track.segs

  return <div className="narrow gps-page">
    <div className="hdr">
      <button className="iconbtn" data-back="/train/cardio" onClick={back} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginInlineStart: 12 }}><h1>{t('GPS run')}</h1><div className="sub">{t('Distance, pace and route')}</div></div>
    </div>

    {run.status === 'idle' && <div className="chips gps-sports" role="radiogroup" aria-label={t('Sport')}>
      {GPS_SPORTS.map(k => <button key={k} type="button" role="radio" aria-checked={run.sport === k}
        className={'chip nocap ichip' + (run.sport === k ? ' on' : '')} onClick={() => setRun(r => ({ ...r, sport: k }))}>
        <Icon name={SPORT_ICON[k]} />{t(SPORT_LABEL[k])}</button>)}
    </div>}

    <div className={'gps-clock' + (run.status === 'paused' ? ' paused' : '')}>
      <div className="gps-time" aria-live="off">{clockText(sec)}</div>
      <div className="gps-stats">
        <div><b>{distText(S, km)}</b><span>{t('Distance')}</span></div>
        {ride ? <div><b>{t('{0} km/h', speedKmh(sec, km))}</b><span>{t('Speed')}</span></div>
          : <div><b>{paceText(sec, km)}</b><span>{t('Pace (min/km)')}</span></div>}
      </div>
      <div className={'gps-signal small' + (fix && !fix.error && fix.acc <= 15 ? ' good' : '')}><Icon name="location" />{signal}</div>
    </div>

    {segs.some(s => s.length >= 2) && <div className="card gps-route"><RouteSketch segments={segs} /></div>}

    {run.status === 'idle' && <>
      <Button variant="primary" icon="play" onClick={start} disabled={fix?.error === 'denied' || fix?.error === 'none'}>{t('Start')}</Button>
      <div className="small dim gps-note">{t('Keep the app open while you go: the screen stays on, and a phone that locks stops the GPS.')}</div>
    </>}
    {run.status === 'run' && <div className="gps-ctl">
      <Button icon="pause" onClick={pause}>{t('Pause')}</Button>
      <Button variant="primary" icon="flag" onClick={finish}>{t('Finish')}</Button>
    </div>}
    {run.status === 'paused' && <div className="gps-ctl">
      <Button icon="play" onClick={resume}>{t('Resume')}</Button>
      <Button variant="primary" icon="flag" onClick={finish}>{t('Finish')}</Button>
    </div>}
    {run.status === 'done' && <div className="gps-ctl">
      <Button variant="ghost" icon="trash" onClick={discard}>{t('Discard')}</Button>
      <Button variant="primary" icon="check" onClick={save} disabled={ms < 60000}>{t('Save')}</Button>
    </div>}

    {splits.length > 0 && <>
      <h4 className="sec">{t('Splits')}</h4>
      <div className="sect-b gps-splits">{splits.map(s => <div key={s.km} className="gps-split">
        <span>{t('Km {0}', s.km)}</span><b>{paceText(s.sec, 1)}</b>
      </div>)}</div>
    </>}
  </div>
}

