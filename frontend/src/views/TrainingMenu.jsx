import { useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, useLang } from '../lib/i18n.js'
import { fmtDate, fmtNum, todayISO, uid, DAYS } from '../lib/format.js'
import {
  SECTION_LABEL, SECTION_ICON, SECTION_TINT, KINDS, KIND_LABEL, KIND_ICON, KIND_SPORT,
  sectionOfKind, kindOfRoutine, routinesOf, planItemsOf, withPlanItem, withRoutineKind, dayPlanOf,
  doneOn, planDone, withPlanDone, activityFor,
} from '../lib/training-menu.js'
import { activitiesOf, withActivity } from '../lib/activities.js'
import { shiftDay } from '../lib/nutrition.js'
import { MOBILE, syncReminder } from '../lib/mobile.js'
import { DEFAULT_GLYPH } from '../lib/glyphs.js'
import { startOrPreview } from '../components/StartSheets.jsx'
import { activitySheet, ActivityRow } from '../components/ActivitySheet.jsx'
import { workoutDetailSheet, confirmSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import CardHead from '../components/CardHead.jsx'
import { Button, NumberField, Row, SelectRow, Stepper, Switch, TextField } from '../components/ui.jsx'
import './TrainingMenu.css'

// The main menu's folders (components/HomeMenu.jsx, lib/training-menu.js): Today's training, and
// Strength, Cardio and Stretching each with its own divisions. Nutrition is its own page.

const update = fn => useStore.getState().update(fn)
const toast = message => useUI.getState().toast(message)
const openSheet = render => useUI.getState().openSheet(render)

const PAGES = ['today', 'strength', 'cardio', 'stretch']
const hhmm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
const WEEK = [1, 2, 3, 4, 5, 6, 0]

function daysText(days) {
  if (!days) return t('Every day')
  return days.slice().sort((a, b) => WEEK.indexOf(a) - WEEK.indexOf(b)).map(d => t(DAYS[d])).join(' ')
}

function dayLabel(d) {
  const today = todayISO()
  if (d === today) return t('Today')
  if (d === shiftDay(today, -1)) return t('Yesterday')
  if (d === shiftDay(today, 1)) return t('Tomorrow')
  return fmtDate(d, true)
}

function start(routine) {
  const S = useStore.getState().S
  if (S.active) { toast(t('Finish the workout in progress first.')); return }
  startOrPreview([routine.id])
}

/** Ticks a cardio or stretching item off on `iso` (and logs it as an activity), or takes that back. */
function toggleDone(item, iso) {
  const S = useStore.getState().S
  const done = planDone(S, iso, item.id)
  const actId = 'p' + iso.replaceAll('-', '') + item.id
  update(s => {
    s.trainingDone = withPlanDone(s.trainingDone, iso, item.id, !done)
    s.activities = withActivity(s.activities, actId, done ? null : activityFor(item, iso, t))
  })
  if (!done) toast(t('Done. It is in your history too.'))
}

// ---------- sheets ----------

function PlanEditor({ id, item, section: section0, kind: kind0 = null, close }) {
  const S = useStore(s => s.S)
  const [section, setSection] = useState(item ? sectionOfKind(item.kind) : section0 || 'strength')
  const [kind, setKind] = useState(item?.kind || kind0)
  const [title, setTitle] = useState(item?.title || '')
  const [routineId, setRoutineId] = useState(item?.routineId || '')
  const [days, setDays] = useState(() => new Set(item?.days || [0, 1, 2, 3, 4, 5, 6]))
  const [time, setTime] = useState(item?.time || '')
  const [min, setMin] = useState(item?.min || (section === 'stretch' ? 15 : 30))
  const [km, setKm] = useState(item?.km || null)
  const [remind, setRemind] = useState(item?.remind === true)
  const k = KINDS[section].includes(kind) ? kind : KINDS[section][0]
  const routines = section === 'cardio' ? [] : routinesOf(S, section)
  const flipDay = d => setDays(old => { const n = new Set(old); if (n.has(d)) { if (n.size > 1) n.delete(d) } else n.add(d); return n })
  const save = () => {
    const value = {
      kind: k, title, routineId: section === 'cardio' ? null : routineId || null,
      days: days.size < 7 ? [...days] : undefined, time: time || undefined,
      min: section === 'strength' ? undefined : min, km: section === 'cardio' ? km : undefined,
      remind: remind && !!time, order: item?.order ?? Date.now(),
    }
    if (!value.title && !value.routineId && section !== 'cardio') value.title = t(KIND_LABEL[k])
    update(s => { s.trainingPlan = withPlanItem(s.trainingPlan, id || uid(), value) })
    close()
    toast(t('Planned'))
    if (MOBILE && value.remind) syncReminder({ ...useStore.getState().S }, true).then(ok => { if (ok === false) toast(t('Allow notifications for openGym in your phone’s settings.')) }).catch(() => {})
  }
  const remove = () => confirmSheet({
    title: t('Remove from the plan?'), message: t('What you already did stays in your history.'), confirmText: t('Remove'), danger: true,
    onConfirm: () => { update(s => { s.trainingPlan = withPlanItem(s.trainingPlan, id, null) }); close() },
  })
  return <>
    <h3>{id ? t('Edit planned training') : t('Plan a training')}</h3>
    {!item && !section0 && <div className="chips fit" role="radiogroup" aria-label={t('Folder')} style={{ marginBottom: 10 }}>
      {['strength', 'cardio', 'stretch'].map(s => <button key={s} type="button" role="radio" aria-checked={section === s}
        className={'chip nocap ichip' + (section === s ? ' on' : '')} onClick={() => { setSection(s); setKind(null); setRoutineId('') }}>
        <Icon name={SECTION_ICON[s]} />{t(SECTION_LABEL[s])}</button>)}
    </div>}
    <div className="chips fit" role="radiogroup" aria-label={t('Type')} style={{ marginBottom: 12, flexWrap: 'wrap' }}>
      {KINDS[section].map(x => <button key={x} type="button" role="radio" aria-checked={k === x}
        className={'chip nocap ichip' + (k === x ? ' on' : '')} onClick={() => setKind(x)}>
        <Icon name={KIND_ICON[x]} />{t(KIND_LABEL[x])}</button>)}
    </div>
    <div className="sect-b" style={{ marginBottom: 12 }}>
      {section !== 'cardio' && <SelectRow icon="clipboard" iconTint="var(--acc)" title={t('Workout')} sheetTitle={t('Workout')} value={routineId}
        onChange={setRoutineId} options={[{ value: '', label: t('None, just a name') }, ...routines.map(r => ({ value: r.id, label: r.name }))]} />}
      <Row icon="clock" iconTint="var(--indigo)" title={t('Time of day')} subtitle={time ? null : t('Any time of day')}>
        <input type="time" className="timef" value={time} aria-label={t('Time of day')} onChange={e => setTime(e.target.value)} />
      </Row>
      <Row icon="bell" iconTint="var(--orange)" title={t('Remind me')} subtitle={time ? t('A notification at {0}.', time) : t('Set a time first.')}>
        <Switch checked={remind && !!time} onChange={on => { if (on && !time) { toast(t('Set a time first.')); return } setRemind(on) }} aria-label={t('Remind me')} />
      </Row>
    </div>
    {(section === 'cardio' || !routineId) && <>
      <TextField value={title} onChange={e => setTitle(e.target.value)} maxLength={60} aria-label={t('Name')}
        placeholder={section === 'cardio' ? t('Name (optional), like “Easy run”') : t('Name, like “Leg day”')} />
      <div style={{ height: 12 }} />
    </>}
    {section !== 'strength' && <div className="row tm-amount">
      <span className="small muted">{t('How long')}</span>
      <Stepper value={min} min={5} max={600} step={5} decimal={false} onChange={setMin} unit={t('min')} ariaLabel={t('Minutes')} />
    </div>}
    {section === 'cardio' && <div className="row tm-amount">
      <span className="small muted">{t('Distance (optional)')}</span>
      <NumberField value={km} nullable onChange={setKm} aria-label={t('Distance (optional)')} placeholder="km" className="input tm-km" />
    </div>}
    <h4 className="sec">{t('On these days')}</h4>
    <div className="chips fit" style={{ marginBottom: 14 }}>
      {WEEK.map(d => <button key={d} type="button" aria-pressed={days.has(d)} className={'chip nocap' + (days.has(d) ? ' on' : '')} onClick={() => flipDay(d)}>{t(DAYS[d])}</button>)}
    </div>
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
    {id && <><div style={{ height: 8 }} /><Button variant="ghost" className="danger" icon="trash" onClick={remove}>{t('Remove')}</Button></>}
  </>
}

export const planEditorSheet = (opts = {}) => openSheet(close => <PlanEditor {...opts} close={close} />)

/** Which division a routine sits in, and a way to its editor. */
function RoutineKind({ routine, close, nav }) {
  const S = useStore(s => s.S)
  const cur = kindOfRoutine(S, routine)
  const pick = kind => { update(s => { s.routineKinds = withRoutineKind(s.routineKinds, routine.id, kind) }); close() }
  return <>
    <h3>{routine.name}</h3>
    {['strength', 'stretch'].map(sec => <div key={sec}>
      <h4 className="sec">{t(SECTION_LABEL[sec])}</h4>
      <div className="chips fit" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
        {KINDS[sec].map(k => <button key={k} type="button" aria-pressed={cur === k} className={'chip nocap ichip' + (cur === k ? ' on' : '')} onClick={() => pick(k)}>
          <Icon name={KIND_ICON[k]} />{t(KIND_LABEL[k])}</button>)}
      </div>
    </div>)}
    <Button icon="pencil" onClick={() => { close(); nav('/plan/r/' + routine.id) }}>{t('Edit workout')}</Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" onClick={close}>{t('Done')}</Button>
  </>
}

// ---------- pieces ----------

function itemSub(x) {
  const it = x.item
  const parts = [t(KIND_LABEL[x.kind])]
  if (x.routine && it?.title && it.title !== x.routine.name) parts.push(x.routine.name)
  if (it?.min) parts.push(t('{0} min', it.min))
  if (it?.km) parts.push(fmtNum(it.km) + ' km')
  if (x.fromWeek) parts.push(t('From your week plan'))
  return parts.join(' · ')
}

function DayItem({ x, d }) {
  const today = todayISO()
  const late = !x.done && x.at != null && d === today && x.at < new Date().getHours() * 60 + new Date().getMinutes()
  const action = x.done
    ? <span className="tm-act on" aria-label={t('Done')}><Icon name="checkCircle" /></span>
    : x.routine
      ? (d === today ? <button type="button" className="tm-act" onClick={e => { e.stopPropagation(); start(x.routine) }} aria-label={t('Start') + ' ' + x.name}><Icon name="play" /></button> : null)
      : (d <= today ? <button type="button" className="tm-act" onClick={e => { e.stopPropagation(); toggleDone(x.item, d) }} aria-label={t('Mark done')}><Icon name="check" /></button> : null)
  const open = () => {
    if (x.item) planEditorSheet({ id: x.item.id, item: x.item })
    else if (x.routine && d === today && !x.done) start(x.routine)
  }
  return <div className={'tm-item' + (x.done ? ' done' : '') + (late ? ' late' : '')} role="button" tabIndex={0} onClick={open}
    onKeyDown={e => { if (e.key === 'Enter') open() }}>
    <span className="tm-time">{x.at == null ? '–' : hhmm(x.at)}</span>
    <span className="tm-ic" style={{ background: SECTION_TINT[x.section] || 'var(--acc)' }}><Icon name={KIND_ICON[x.kind] || 'dumbbell'} /></span>
    <span className="grow"><span className="tt">{x.name || t(KIND_LABEL[x.kind])}</span><span className="ss">{itemSub(x)}{x.item?.remind && <Icon name="bell" className="tm-bell" />}</span></span>
    {x.done && !x.routine && x.item
      ? <button type="button" className="tm-act on" onClick={e => { e.stopPropagation(); toggleDone(x.item, d) }} aria-label={t('Not done')}><Icon name="checkCircle" /></button>
      : action}
  </div>
}

function PlannedCard({ S, section, kind }) {
  const items = planItemsOf(S).filter(it => sectionOfKind(it.kind) === section && (!kind || it.kind === kind))
  const routineName = id => S.routines.find(r => r.id === id)?.name
  return <div className="card">
    <CardHead icon="calendar" tint="var(--indigo)" title={t('Planned')} sub={items.length ? null : t('Nothing planned yet')}
      action={<Button size="sm" icon="plus" onClick={() => planEditorSheet({ section, kind })}>{t('Add to plan')}</Button>} />
    {items.length > 0 && <div className="sect-b">{items.map(it => <Row key={it.id} icon={KIND_ICON[it.kind]} iconTint={SECTION_TINT[section]}
      title={it.title || routineName(it.routineId) || t(KIND_LABEL[it.kind])}
      subtitle={[daysText(it.days), it.time || t('Any time of day'), it.min ? t('{0} min', it.min) : null, it.remind ? t('Reminder on') : null].filter(Boolean).join(' · ')}
      accessory="chevron" onClick={() => planEditorSheet({ id: it.id, item: it })} />)}</div>}
  </div>
}

function RoutinesCard({ S, section, kind, nav }) {
  const list = routinesOf(S, section, kind)
  const add = () => {
    const r = { id: uid(), name: kind ? t(KIND_LABEL[kind]) : t('New routine'), emoji: DEFAULT_GLYPH, ex: [] }
    const k = kind || KINDS[section][0]
    update(s => { s.routines.push(r); s.routineKinds = withRoutineKind(s.routineKinds, r.id, k) })
    nav('/plan/r/' + r.id)
  }
  return <div className="card">
    <CardHead icon="clipboard" tint={SECTION_TINT[section]} title={t('My workouts')}
      sub={list.length ? null : section === 'stretch' ? t('Make a stretching routine from the exercise library.') : t('No workouts here yet.')}
      action={<Button size="sm" icon="plus" onClick={add}>{t('New workout')}</Button>} />
    {list.length > 0 && <div className="sect-b">{list.map(r => <div key={r.id} className="tm-routine">
      <button type="button" className="grow" onClick={() => openSheet(close => <RoutineKind routine={r} close={close} nav={nav} />)}>
        <span className="tt">{r.name}</span>
        <span className="ss">{t(KIND_LABEL[kindOfRoutine(S, r)])} · {t('{0} exercises', (r.ex || []).length)}</span>
      </button>
      <Button size="sm" variant="tinted" icon="play" onClick={() => start(r)} aria-label={t('Start') + ' ' + r.name}>{t('Start')}</Button>
    </div>)}</div>}
    {list.length > 0 && <div className="muted small" style={{ marginTop: 8 }}>{t('Tap a workout to move it to another division.')}</div>}
  </div>
}

function ActivitiesCard({ S, section, kind }) {
  const kinds = kind ? [kind] : KINDS[section]
  const sports = new Set(kinds.map(k => KIND_SPORT[k]))
  const list = activitiesOf(S).filter(a => sports.has(a.sport)).slice(0, 8)
  const sport = KIND_SPORT[kinds[0]]
  return <div className="card">
    <CardHead icon="history" tint="var(--teal)" title={t('Recent')} sub={list.length ? null : t('Nothing logged yet. Sessions from your watch or Health Connect show up here too.')}
      action={<Button size="sm" icon="plus" onClick={() => activitySheet({ sport })}>{t('Log')}</Button>} />
    {list.length > 0 && <div className="list">{list.map(a => <ActivityRow key={a.id} a={a} />)}</div>}
  </div>
}

// ---------- pages ----------

function Today({ S }) {
  const [params, setParams] = useSearchParams()
  const today = todayISO()
  const d = /^\d{4}-\d{2}-\d{2}$/.test(params.get('d') || '') ? params.get('d') : today
  const go = n => { const next = shiftDay(d, n); setParams(next === today ? {} : { d: next }, { replace: true }) }
  const items = dayPlanOf(S, d)
  const done = doneOn(S, d)
  const left = items.filter(x => !x.done).length
  return <>
    <div className="nu-day tm-day">
      <button className="iconbtn" onClick={() => go(-1)} aria-label={t('Previous day')}><Icon name="chevronLeft" /></button>
      <b>{dayLabel(d)}</b>
      <button className="iconbtn" onClick={() => go(1)} aria-label={t('Next day')}><Icon name="chevronRight" /></button>
    </div>
    <div className="card">
      <CardHead icon="calendar" tint="var(--acc)" title={t('Planned')}
        sub={items.length ? (left ? t('{0} of {1} still to do', left, items.length) : t('All done. Nice.')) : null}
        action={<Button size="sm" icon="plus" onClick={() => planEditorSheet({})}>{t('Add to plan')}</Button>} />
      {items.length ? <div className="tm-list">{items.map(x => <DayItem key={x.key} x={x} d={d} />)}</div>
        : <div className="muted small">{t('Nothing planned for this day. Plan a training with its time, or rest.')}</div>}
    </div>
    {(done.workouts.length > 0 || done.activities.length > 0) && <div className="card">
      <CardHead icon="checkCircle" tint="var(--green)" title={t('Logged this day')} />
      <div className="list">
        {done.workouts.map(w => <Row key={w.id} icon="dumbbell" iconTint="var(--orange)" title={w.name || t('Workout')}
          subtitle={w.start && w.end > w.start ? t('{0} min', Math.round((w.end - w.start) / 60000)) : null} accessory="chevron" onClick={() => workoutDetailSheet(w)} />)}
        {done.activities.map(a => <ActivityRow key={a.id} a={a} showDate={false} />)}
      </div>
    </div>}
    {!MOBILE && items.some(x => x.item?.remind) && <div className="muted small" style={{ margin: '0 4px 14px' }}>{t('Alerts ring only in the phone app. Here you still see the day’s agenda.')}</div>}
  </>
}

function Section({ S, section, nav }) {
  const [kind, setKind] = useState(null)
  return <>
    <div className="chips tm-kinds" role="radiogroup" aria-label={t('Division')}>
      <button type="button" role="radio" aria-checked={!kind} className={'chip nocap' + (!kind ? ' on' : '')} onClick={() => setKind(null)}>{t('All')}</button>
      {KINDS[section].map(k => <button key={k} type="button" role="radio" aria-checked={kind === k}
        className={'chip nocap ichip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}><Icon name={KIND_ICON[k]} />{t(KIND_LABEL[k])}</button>)}
    </div>
    <PlannedCard S={S} section={section} kind={kind} />
    {section !== 'cardio' && <RoutinesCard S={S} section={section} kind={kind} nav={nav} />}
    {section !== 'strength' && <ActivitiesCard S={S} section={section} kind={kind} />}
  </>
}

const SUBTITLE = {
  today: 'The day’s plan, by time',
  strength: 'Gym, HIIT, CrossFit, WOD, Hyrox',
  cardio: 'Running, swimming, cycling and more',
  stretch: 'Stretching, mobility and yoga',
}

export default function TrainingMenu() {
  useLang()
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const { section } = useParams()
  if (section === 'nutrition') return <Navigate to="/nutrition" replace />
  if (!PAGES.includes(section)) return <Navigate to="/home" replace />
  return <div className="narrow tm-page">
    <div className="hdr">
      <button className="iconbtn" data-back="/home" onClick={() => nav('/home')} aria-label={t('Home')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginInlineStart: 12 }}><h1>{t(SECTION_LABEL[section])}</h1><div className="sub">{t(SUBTITLE[section])}</div></div>
    </div>
    {section === 'today' ? <Today S={S} /> : <Section key={section} S={S} section={section} nav={nav} />}
  </div>
}
