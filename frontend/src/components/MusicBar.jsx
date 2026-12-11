// Weighty: the music playing on the phone, under the workout header: ⏮ ⏯ ⏭ and, with
// Notification access, the song's name (lib/music.js). Android only; off in Settings → During a
// workout → Music controls.
import { useEffect, useState } from 'react'
import { t } from '../lib/i18n.js'
import { musicAvailable, musicState, musicControl, openMusicAccess, musicLine } from '../lib/music.js'
import { useUI } from '../store/useUI.js'
import { Button } from './ui.jsx'
import Icon from './Icon.jsx'

const POLL_MS = 3000

export function MusicBarView({ st, onControl, onAccess }) {
  const line = musicLine(st)
  return <div className="musicbar" role="group" aria-label={t('Music')}>
    <span className="musicbar-i" aria-hidden="true"><Icon name="speaker" /></span>
    <div className="musicbar-m">
      {line
        ? <div className="musicbar-t">{line}</div>
        : st?.access
          ? <div className="musicbar-t muted">{t('No music playing')}</div>
          : <button type="button" className="musicbar-link" onClick={onAccess}>{t('Show the song’s name')}</button>}
    </div>
    <button type="button" className="iconbtn musicbar-prev" aria-label={t('Previous song')} onClick={() => onControl('prev')}><Icon name="skipForward" /></button>
    <button type="button" className="iconbtn musicbar-play" aria-label={st?.playing ? t('Pause music') : t('Play music')} onClick={() => onControl('toggle')}>
      <Icon name={st?.playing ? 'pause' : 'play'} />
    </button>
    <button type="button" className="iconbtn" aria-label={t('Next song')} onClick={() => onControl('next')}><Icon name="skipForward" /></button>
  </div>
}

const accessSheet = () => useUI.getState().openSheet(close => <>
  <h3>{t('Show the song’s name')}</h3>
  <p className="muted">{t('Android only tells an app what is playing when it has Notification access. Turn on Weighty in the list that opens. Weighty reads no notifications, only the song playing.')}</p>
  <Button variant="primary" onClick={() => { close(); openMusicAccess() }}>{t('Open Notification access')}</Button>
  <div style={{ height: 8 }} />
  <Button onClick={close}>{t('Not now')}</Button>
</>)

export default function MusicBar() {
  const [ok, setOk] = useState(false)
  const [st, setSt] = useState(null)
  useEffect(() => {
    let live = true
    let tm = null
    const tick = async () => {
      if (document.visibilityState === 'visible') {
        const s = await musicState()
        if (live && s) setSt(s)
      }
      if (live) tm = setTimeout(tick, POLL_MS)
    }
    musicAvailable().then(a => { if (live && a) { setOk(true); tick() } })
    return () => { live = false; clearTimeout(tm) }
  }, [])
  if (!ok) return null
  const control = async action => {
    if (action === 'toggle' && st) setSt({ ...st, playing: !st.playing })
    await musicControl(action)
    setTimeout(() => musicState().then(s => s && setSt(s)), 400)
  }
  return <MusicBarView st={st} onControl={control} onAccess={accessSheet} />
}
