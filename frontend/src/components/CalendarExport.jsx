import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { todayISO, fmtDate, exerciseNameText } from '../lib/format.js'
import { EXIDX } from '../lib/exercises.js'
import { MOBILE, shareExport } from '../lib/mobile.js'
import { ICS_WEEKS, plannedDays, plannedIcs, googleLink, readTime } from '../lib/calendar-export.js'
import { Button, Segmented } from './ui.jsx'
import Icon from './Icon.jsx'

// Plan → Add to calendar (lib/calendar-export.js): the coming sessions into Google Calendar one
// at a time, or all of them as an .ics file any calendar imports, at the time you train, with a
// reminder before. No account needed. The time and the reminder are kept on this device.

const KEY = 'weighty_cal'
const ALARMS = [0, 15, 30, 60]
const load = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}')
    const { h, m } = readTime(v.time)
    return { time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, weeks: ICS_WEEKS.includes(v.weeks) ? v.weeks : 4, alarm: ALARMS.includes(v.alarm) ? v.alarm : 30 }
  } catch { return { time: '18:00', weeks: 4, alarm: 30 } }
}
const keep = v => { try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* private mode */ } }
const exName = id => (EXIDX[id] ? exerciseNameText(EXIDX[id]) : id)

function CalendarExport({ close }) {
  const S = useStore(s => s.S)
  const [cfg, setCfg] = useState(load)
  const set = patch => { const next = { ...cfg, ...patch }; setCfg(next); keep(next) }
  const today = todayISO()
  const days = plannedDays(S, today, cfg.weeks * 7)
  const save = async () => {
    const text = plannedIcs(useStore.getState().S, { today, weeks: cfg.weeks, time: cfg.time, alarm: cfg.alarm, names: exName })
    const name = `weighty-${today}.ics`
    close()
    try {
      if (MOBILE) await shareExport(text, name)
      else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' })); a.download = name; a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 60000)
      }
      useUI.getState().toast(t('Calendar file ready. Open it to add the sessions.'))
    } catch { /* share sheet dismissed */ }
  }
  const open = day => window.open(googleLink(day, { time: cfg.time, details: day.routines.flatMap(r => (r.ex || []).map(e => exName(e.id))).join('\n') }), '_blank', 'noopener,noreferrer')
  return <>
    <h3>{t('Add to calendar')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>
      {t('Your planned sessions in Google Calendar, Apple Calendar or Outlook, at the time you train.')}
    </div>
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
      <span>{t('At what time')}</span>
      <input className="input" type="time" value={cfg.time} style={{ width: 150 }} onChange={e => e.target.value && set({ time: e.target.value })} />
    </label>
    <div className="small muted" style={{ margin: '4px 2px 6px' }}>{t('Reminder')}</div>
    <Segmented value={cfg.alarm} onChange={v => set({ alarm: v })} options={ALARMS.map(a => ({ value: a, label: a ? t('{0} min before', a) : t('None') }))} />
    <div className="small muted" style={{ margin: '12px 2px 6px' }}>{t('How far ahead')}</div>
    <Segmented value={cfg.weeks} onChange={v => set({ weeks: v })} options={ICS_WEEKS.map(w => ({ value: w, label: t('{0} wk', w) }))} />
    <div style={{ height: 14 }} />
    <Button variant="primary" icon="calendar" onClick={save} disabled={!days.length}>{t('Export calendar file (.ics)')}</Button>
    <div className="small dim" style={{ margin: '4px 2px 14px' }}>
      {days.length ? t('Planned sessions: {0}', days.length) : t('Nothing planned in these weeks. Give a day a routine first.')}
    </div>
    {days.length > 0 && <>
      <div className="small muted" style={{ margin: '0 2px 6px' }}>{t('Or one at a time in Google Calendar')}</div>
      <div className="sect-b">{days.slice(0, 5).map(day => <button key={day.iso} type="button" className="row tap" onClick={() => open(day)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'none', border: 0, color: 'inherit', textAlign: 'start' }}>
        <div style={{ flex: 1 }}><div>{day.routines.map(r => r.name).join(' + ')}</div><div className="small dim">{fmtDate(day.iso, true, true)} · {cfg.time}</div></div>
        <Icon name="chevronRight" className="chev" />
      </button>)}</div>
    </>}
  </>
}

export const calendarExportSheet = () => useUI.getState().openSheet(close => <CalendarExport close={close} />)
