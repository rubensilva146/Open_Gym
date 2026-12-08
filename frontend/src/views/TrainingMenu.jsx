import { useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, useLang } from '../lib/i18n.js'
import { fmtDate, fmtNum, todayISO, uid, DAYS } from '../lib/format.js'
import {
  SECTION_LABEL, SECTION_ICON, SECTION_TINT, KINDS, KIND_LABEL, KIND_ICON,
  sectionOfKind, kindOfRoutine, routinesOf, withPlanItem, withRoutineKind, dayPlanOf,
  doneOn, planDone, withPlanDone, activityFor,
  isStarterRoutine, stretchParts, stretchesOf,
} from '../lib/training-menu.js'
import { withActivity } from '../lib/activities.js'
import { shiftDay } from '../lib/nutrition.js'
import { MOBILE, syncReminder } from '../lib/mobile.js'
import { DEFAULT_GLYPH } from '../lib/glyphs.js'
import { startOrPreview } from '../components/StartSheets.jsx'
import { ActivityRow, distText } from '../components/ActivitySheet.jsx'
import { CARDIO_PLANS, planProgress, stepText, maxHrOf, zoneBpm, ZONE_NAME, MAX_HR_MIN, MAX_HR_MAX } from '../lib/cardio-plans.js'
import { cardioRecords, runBests, hyroxBest, paceText } from '../lib/cardio-records.js'
import { SPORT_LABEL, SPORT_ICON } from '../lib/activities.js'
import { clockText } from '../lib/wod-timer.js'
import { QUICK_MINUTES, QUICK_EQUIP, QUICK_FOCUS, quickWorkout, strengthTest, lastTest, makeRoutine, TEST_NAME, TEST_EVERY_WEEKS } from '../lib/habits.js'
import { mainLifts } from '../lib/progress.js'
import { exOr, allExercises, matchExercise } from '../lib/exercises.js'
import { Thumb } from '../components/Media.jsx'
import { exerciseNameFor } from '../lib/i18n.js'
import { exerciseNameText } from '../lib/format.js'
import { workoutDetailSheet, confirmSheet, exerciseDetailSheet, addToRoutineSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import CardHead from '../components/CardHead.jsx'
import { Button, NumberField, Row, SearchField, SelectRow, Stepper, Switch, TextField } from '../components/ui.jsx'
import WodTimer from './WodTimer.jsx'
import GpsRun from './GpsRun.jsx'
import './TrainingMenu.css'

// The main menu's folders (components/HomeMenu.jsx, lib/training-menu.js): Today's training, and
// Strength, Cardio and Stretching each with its own divisions. Nutrition is its own page.

const update = fn => useStore.getState().update(fn)
const toast = message => useUI.getState().toast(message)
const openSheet = render => useUI.getState().openSheet(render)

const PAGES = ['today', 'strength', 'cardio', 'stretch', 'timer', 'gps']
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

function RoutinesCard({ S, section, kind, nav }) {
  const list = routinesOf(S, section, kind).filter(r => kind || !isStarterRoutine(r))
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
      <button type="button" className="grow" onClick={() => nav('/plan/r/' + r.id)}>
        <span className="tt">{r.name}</span>
        <span className="ss">{t(KIND_LABEL[kindOfRoutine(S, r)])} · {t('{0} exercises', (r.ex || []).length)}</span>
      </button>
      <button type="button" className="iconbtn tm-move" onClick={() => openSheet(close => <RoutineKind routine={r} close={close} nav={nav} />)}
        aria-label={t('Division') + ': ' + r.name}><Icon name="swap" /></button>
      <Button size="sm" variant="tinted" icon="play" onClick={() => start(r)} aria-label={t('Start') + ' ' + r.name}>{t('Start')}</Button>
    </div>)}</div>}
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
      {/* Weighty: the first chip is the workouts you made; the ready-made ones are under their kind. */}
      <button type="button" role="radio" aria-checked={!kind} className={'chip nocap' + (!kind ? ' on' : '')} onClick={() => setKind(null)}>{t('Mine')}</button>
      {KINDS[section].map(k => <button key={k} type="button" role="radio" aria-checked={kind === k}
        className={'chip nocap ichip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}><Icon name={KIND_ICON[k]} />{t(KIND_LABEL[k])}</button>)}
    </div>
    {/* A run, walk or ride with the phone's GPS (views/GpsRun.jsx). */}
    {section === 'cardio' && <div className="card tap-host hmenu-card">
      <CardHead icon="location" tint="var(--acc)" eyebrow={t('Run · Walk · Ride')} title={t('GPS run')}
        sub={t('Distance, pace and route')} open={{ onClick: () => nav('/train/gps') }} action={<Icon name="chevronRight" className="chev" />} />
    </div>}
    {/* The HIIT / WOD timer (views/WodTimer.jsx): for the classes and WODs that need only a clock. */}
    {section === 'strength' && <div className="card tap-host hmenu-card">
      <CardHead icon="timer" tint="var(--acc)" eyebrow={section === 'cardio' ? t('Intervals · Hyrox') : 'EMOM · AMRAP · Tabata · Hyrox'} title={t('Timer')}
        sub={t('WODs, intervals and Hyrox')} open={{ onClick: () => nav('/train/timer?from=' + section) }} action={<Icon name="chevronRight" className="chev" />} />
    </div>}
    {section === 'cardio' && <CardioPlanCard S={S} nav={nav} />}
    {section === 'strength' && <QuickWorkoutCard />}
    {section === 'strength' && <StrengthTestCard S={S} />}
    {/* The folders hold the workouts you made, and a way to make one; the day's plan is Today's. */}
    <RoutinesCard S={S} section={section} kind={kind} nav={nav} />
    {section === 'stretch' && <StretchLibraryCard S={S} />}
    {section === 'cardio' && <CardioRecordsCard S={S} />}
  </>
}

// Weighty: the stretches only (catalogue "stretching"), by body part, to read or add to a routine.
function StretchLibraryCard({ S }) {
  const [bp, setBp] = useState('')
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(20)
  const all = allExercises(S)
  const parts = stretchParts(all)
  const list = stretchesOf(all, { bp, match: q.trim() ? e => matchExercise(e, q) : null })
  return <div className="card tm-stretch">
    <CardHead icon="stretch" tint="var(--teal)" title={t('Stretches')} sub={t('{0} stretches, with how to do each one', list.length)} />
    <SearchField value={q} onChange={e => { setQ(e.target.value); setShown(20) }} onClear={() => setQ('')} placeholder={t('Search stretches')} aria-label={t('Search stretches')} />
    <div className="chips tm-kinds" style={{ marginTop: 8 }}>
      <button type="button" aria-pressed={!bp} className={'chip nocap' + (!bp ? ' on' : '')} onClick={() => { setBp(''); setShown(20) }}>{t('All')}</button>
      {parts.map(b => <button key={b} type="button" aria-pressed={bp === b} className={'chip' + (bp === b ? ' on' : '')} onClick={() => { setBp(b); setShown(20) }}>{t(b)}</button>)}
    </div>
    {list.length ? <div className="list">{list.slice(0, shown).map(e => <div key={e.id} className="item tap-host">
      <Thumb ex={e} />
      <button type="button" className="grow item-open tap-main" aria-haspopup="dialog" onClick={() => exerciseDetailSheet(e)}>
        <span className="tt">{exerciseNameFor(e)}</span><span className="ss capitalize">{t(e.bp)}</span></button>
      <button type="button" className="iconbtn lib-add" aria-label={t('Add to my plan')} onClick={() => addToRoutineSheet(e)}><Icon name="plus" /></button>
    </div>)}</div> : <div className="muted small">{t('No stretches match.')}</div>}
    {list.length > shown && <Button variant="ghost" onClick={() => setShown(n => n + 40)}>{t('Show more')}</Button>}
  </div>
}

/** Puts a made-up routine into S.routines (replacing the last one with its id) and starts it. */
function startMade(id, name, ex) {
  useStore.getState().update(s => {
    s.routines = (Array.isArray(s.routines) ? s.routines : []).filter(r => r?.id !== id)
    s.routines.push(makeRoutine(id, name, ex))
  })
  startOrPreview([id])
}

const QUICK_LABEL = {
  bodyweight: 'Body weight', dumbbells: 'Dumbbells', gym: 'Gym',
  full: 'Full body', upper: 'Upper body', lower: 'Lower body',
}

/** A quick workout (lib/habits.js): the time, the kit and the focus, and it is made up for you. */
function QuickSheet({ close }) {
  const [minutes, setMinutes] = useState(30)
  const [equip, setEquip] = useState('dumbbells')
  const [focus, setFocus] = useState('full')
  const [seed, setSeed] = useState(() => Math.floor(Date.now() / 86400e3))
  const ex = quickWorkout({ minutes, equip, focus, seed })
  const chips = (list, value, set, label) => <div className="chips fit" style={{ marginBottom: 12 }}>
    {list.map(v => <button key={v} type="button" aria-pressed={value === v} className={'chip nocap' + (value === v ? ' on' : '')} onClick={() => set(v)}>{label(v)}</button>)}
  </div>
  return <>
    <h3>{t('Quick workout')}</h3>
    <h4 className="sec">{t('Time')}</h4>
    {chips(QUICK_MINUTES, minutes, setMinutes, m => t('{0} min', m))}
    <h4 className="sec">{t('Equipment')}</h4>
    {chips(QUICK_EQUIP, equip, setEquip, v => t(QUICK_LABEL[v]))}
    <h4 className="sec">{t('Focus')}</h4>
    {chips(QUICK_FOCUS, focus, setFocus, v => t(QUICK_LABEL[v]))}
    <div className="sect-b">{ex.map((x, i) => <Row key={i} title={exerciseNameText(exOr(x.id))} value={x.sets + ' × ' + x.reps} />)}</div>
    <div style={{ marginTop: 10 }}>
      <Button size="sm" variant="ghost" icon="shuffle" onClick={() => setSeed(n => n + 1)}>{t('Another one')}</Button>
    </div>
    <div style={{ height: 10 }} />
    <Button variant="primary" icon="play" onClick={() => { close(); startMade('quick', t('Quick workout'), ex) }}>{t('Start')}</Button>
  </>
}

function QuickWorkoutCard() {
  return <div className="card tap-host hmenu-card">
    <CardHead icon="bolt" tint="var(--orange)" title={t('Quick workout')} sub={t('No plan? Pick the time and the kit, and go.')}
      open={{ onClick: () => useUI.getState().openSheet(close => <QuickSheet close={close} />) }} action={<Icon name="chevronRight" className="chev" />} />
  </div>
}

/** Strength test day (lib/habits.js): a heavy set of 5 of each main lift, every few weeks. */
function StrengthTestCard({ S }) {
  const lifts = mainLifts(S, 4)
  const ex = strengthTest(S, lifts)
  if (!ex.length) return null
  const last = lastTest(S)
  const weeks = last ? Math.floor((Date.now() - new Date(last + 'T12:00:00').getTime()) / (7 * 86400e3)) : null
  const due = weeks == null || weeks >= TEST_EVERY_WEEKS
  const nextIso = last ? shiftDay(last, TEST_EVERY_WEEKS * 7) : null
  const open = () => useUI.getState().openSheet(close => <>
    <h3>{t('Strength test')}</h3>
    <div className="muted small" style={{ marginBottom: 10 }}>{t('Warm up well, then one set of each lift at about 85% of your estimated 1RM. Do as many good reps as you can: your 1RM updates from them.')}</div>
    <div className="sect-b">{ex.map(x => <Row key={x.id} title={exerciseNameText(exOr(x.id))} value={fmtNum(x.weight) + ' ' + (S.unit || 'kg') + ' × 5+'} />)}</div>
    <div style={{ height: 12 }} />
    <Button variant="primary" icon="play" onClick={() => { close(); startMade('strength-test', t(TEST_NAME), ex) }}>{t('Start the test')}</Button>
  </>)
  return <div className="card tap-host hmenu-card">
    <CardHead icon="gauge" tint="var(--purple)" title={t('Strength test')}
      sub={last ? (due ? t('Last test on {0}. Time for a new one.', fmtDate(last, true)) : t('Last test on {0}. Next one around {1}.', fmtDate(last, true), fmtDate(nextIso, true))) : t('See where your main lifts stand, every 8 weeks.')}
      open={{ onClick: open }} action={<Icon name="chevronRight" className="chev" />} />
  </div>
}

/** A running plan (lib/cardio-plans.js): pick one, then the next session is one tap away. */
function CardioPlanCard({ S, nav }) {
  const pr = planProgress(S)
  const choose = p => useStore.getState().update(s => { s.cardioPlan = { id: p.id, start: todayISO(), done: {} } })
  const pick = () => useUI.getState().openSheet(close => <>
    <h3>{t('Running plans')}</h3>
    <div className="sect-b">{CARDIO_PLANS.filter(p => !p.zones).map(p => <Row key={p.id} icon="figureRun" iconTint="var(--red)" title={t(p.name)} subtitle={t(p.desc)} accessory="chevron"
      onClick={() => { choose(p); close() }} />)}</div>
    <h4 className="sec">{t('By heart-rate zone')}</h4>
    <div className="sect-b">{CARDIO_PLANS.filter(p => p.zones).map(p => <Row key={p.id} icon="heart" iconTint="var(--red)" title={t(p.name)} subtitle={t(p.desc)} accessory="chevron"
      onClick={() => { choose(p); close() }} />)}</div>
    <MaxHrField />
    {pr && <><div style={{ height: 10 }} /><Button variant="ghost" className="danger" onClick={() => { useStore.getState().update(s => { s.cardioPlan = null }); close() }}>{t('Stop the plan')}</Button></>}
    <div style={{ height: 8 }} /><Button variant="ghost" onClick={close}>{t('Cancel')}</Button>
  </>)
  if (!pr) return <div className="card tap-host hmenu-card">
    <CardHead icon="flag" tint="var(--red)" title={t('Running plans')} sub={t('From zero to a marathon, and by heart-rate zone like a Garmin.')}
      open={{ onClick: pick }} action={<Icon name="chevronRight" className="chev" />} />
  </div>
  const nx = pr.next
  return <div className="card">
    <CardHead icon="flag" tint="var(--red)" eyebrow={t(pr.plan.name)} title={nx ? t('Week {0}, session {1}', nx.week, nx.n) : t('Plan finished')}
      sub={t('{0} of {1} sessions done', pr.done, pr.total)} action={<Button size="sm" variant="ghost" icon="pencil" onClick={pick}>{t('Change')}</Button>} />
    <div className="tm-bar" aria-hidden="true"><i style={{ width: (pr.done / pr.total * 100) + '%' }} /></div>
    {nx && <>
      <div className="small" style={{ marginTop: 8 }}><b>{t(nx.title)}</b> · {t('{0} min', nx.min)}</div>
      <div className="wod-steps tm-plan-steps">{nx.steps.map((x, i) => <span key={i} className={'wod-step wod-s-' + x.kind}>{stepText(x.sec)}{x.z ? ' Z' + x.z : ''}</span>)}</div>
      <ZoneKey steps={nx.steps} maxHr={maxHrOf(S)} />
      <div style={{ height: 10 }} />
      <Button variant="primary" icon="play" onClick={() => nav('/train/timer?from=cardio&plan=' + pr.plan.id + ':' + nx.key)}>{t('Start the session')}</Button>
    </>}
  </div>
}

/** The zones a session uses, with their beats per minute once the maximum heart rate is set. */
function ZoneKey({ steps, maxHr }) {
  const zs = [...new Set(steps.map(x => x.z).filter(Boolean))].sort()
  if (!zs.length) return null
  return <div className="small dim tm-zones">{zs.map(z => { const b = zoneBpm(z, maxHr); return 'Z' + z + ' ' + t(ZONE_NAME[z]) + (b ? ' ' + b[0] + '–' + b[1] : '') }).join(' · ')}{maxHr ? ' bpm' : ''}</div>
}

/** The maximum heart rate the zones are worked out from (a plain setting, S.maxHr). */
function MaxHrField() {
  const maxHr = useStore(s => maxHrOf(s.S))
  return <>
    <h4 className="sec">{t('Maximum heart rate')}</h4>
    <div className="card" style={{ padding: 12 }}>
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span>{t('Max HR')}</span>
        <Stepper value={maxHr || 190} min={MAX_HR_MIN} max={MAX_HR_MAX} decimal={false} unit="bpm" ariaLabel={t('Maximum heart rate')}
          onChange={v => useStore.getState().update(s => { s.maxHr = v })} />
      </label>
      <div className="small dim" style={{ marginTop: 8 }}>{maxHr ? t('Your watch shows it, or use 220 minus your age.') : t('Not set yet. Your watch shows it, or use 220 minus your age.')}</div>
    </div>
  </>
}

/** The longest, farthest and fastest of each sport, and the best running times. */
function CardioRecordsCard({ S }) {
  const recs = cardioRecords(S).filter(r => r.sport !== 'other').slice(0, 6)
  const bests = runBests(S)
  const hx = hyroxBest(S)
  if (!recs.length && hx == null) return null
  return <div className="card">
    <CardHead icon="trophy" tint="var(--yellow)" title={t('Cardio records')} sub={t('From the activities you logged')} />
    {bests.length > 0 && <div className="sect-b">{bests.map(b => <Row key={b.label} icon="figureRun" title={t(b.label)} subtitle={fmtDate(b.from.d, true)} value={clockText(b.sec)} />)}</div>}
    {hx != null && <div className="sect-b"><Row icon="flame" title="Hyrox" subtitle={t('Best time')} value={clockText(hx)} /></div>}
    <div className="sect-b">{recs.map(r => <Row key={r.sport} icon={SPORT_ICON[r.sport]} title={t(SPORT_LABEL[r.sport])}
      subtitle={[t('Longest: {0} min', r.longest.min), r.farthest ? t('Farthest: {0}', distText(S, r.farthest.km)) : null, r.fastest ? t('Fastest: {0}', paceText(r.sport, r.pace, fmtNum)) : null].filter(Boolean).join(' · ')} />)}</div>
  </div>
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
  if (section === 'timer') return <WodTimer />
  if (section === 'gps') return <GpsRun />
  return <div className="narrow tm-page">
    <div className="hdr">
      <button className="iconbtn" data-back="/home" onClick={() => nav('/home')} aria-label={t('Home')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginInlineStart: 12 }}><h1>{t(SECTION_LABEL[section])}</h1><div className="sub">{t(SUBTITLE[section])}</div></div>
    </div>
    {section === 'today' ? <Today S={S} /> : <Section key={section} S={S} section={section} nav={nav} />}
  </div>
}
