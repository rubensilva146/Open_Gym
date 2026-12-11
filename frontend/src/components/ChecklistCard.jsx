import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtNum, todayISO, uid } from '../lib/format.js'
import { isOn } from '../lib/modules.js'
import { useVitalsDay } from './useVitalsDay.js'
import { withActivity } from '../lib/activities.js'
import { withStamped } from '../lib/nutrition.js'
import { checklistOn, habitsOf, withHabitDone, stepGoalOf, stepsOn, withSteps, DEFAULT_STEP_GOAL } from '../lib/habits.js'
import Icon from './Icon.jsx'
import CardHead from './CardHead.jsx'
import { Button, NumberField, Row, TextField } from './ui.jsx'
import './ChecklistCard.css'

// Today's checklist (lib/habits.js, docs/WEIGHTY_ROADMAP.md phase 5): train or rest actively,
// protein, water, supplements, steps and habits of your own, ticked off by what you log.

const update = fn => useStore.getState().update(fn)
const openSheet = r => useUI.getState().openSheet(r)
const toast = m => useUI.getState().toast(m)
const ICON = { train: 'dumbbell', rest: 'steps', protein: 'target', water: 'drop', supps: 'pill', steps: 'steps', habit: 'check' }

function StepsSheet({ d, health, close }) {
  const S = useStore.getState().S
  const [n, setN] = useState(stepsOn(S, d, 0) || null)
  const [goal, setGoal] = useState(stepGoalOf(S) || DEFAULT_STEP_GOAL)
  const save = () => {
    update(s => { s.steps = withSteps(s.steps, d, Number(n) || 0); s.stepGoal = Math.max(0, Math.round(Number(goal) || 0)) })
    close()
  }
  return <>
    <h3>{t('Steps')}</h3>
    {health > 0 && <div className="muted small" style={{ marginBottom: 8 }}>{t('Your phone counted {0} today.', fmtNum(health))}</div>}
    <div className="ck-form">
      <label className="ck-field"><span>{t('Today')}</span><NumberField nullable decimal={false} value={n} onChange={setN} aria-label={t('Steps today')} /></label>
      <label className="ck-field"><span>{t('Daily goal')}</span><NumberField decimal={false} value={goal} onChange={setGoal} aria-label={t('Daily goal')} /></label>
    </div>
    <div className="muted small" style={{ marginTop: 6 }}>{t('A goal of 0 takes steps off the checklist.')}</div>
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
  </>
}

function EditSheet({ close }) {
  const S = useStore(s => s.S)
  const [name, setName] = useState('')
  const habits = habitsOf(S)
  const add = () => {
    if (!name.trim()) return
    update(s => { s.habits = withStamped(s.habits, uid(), { name: name.trim().slice(0, 60) }) })
    setName('')
  }
  return <>
    <h3>{t('Your checklist')}</h3>
    <div className="muted small" style={{ marginBottom: 10 }}>{t('Training, food, water and steps tick themselves off. Add habits of your own below.')}</div>
    {habits.length > 0 && <div className="sect-b">{habits.map(h => <Row key={h.id} icon="check" title={h.name}>
      <button type="button" className="iconbtn" aria-label={t('Remove')} onClick={() => update(s => { s.habits = withStamped(s.habits, h.id, null) })}><Icon name="xmark" /></button>
    </Row>)}</div>}
    <div style={{ height: 8 }} />
    <TextField value={name} onChange={e => setName(e.target.value)} placeholder={t('A habit, like “10 minutes of reading”')} aria-label={t('New habit')} maxLength={60}
      onKeyDown={e => { if (e.key === 'Enter') add() }} />
    <div style={{ height: 8 }} />
    <Button icon="plus" onClick={add} disabled={!name.trim()}>{t('Add habit')}</Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" onClick={close}>{t('Done')}</Button>
  </>
}

export default function ChecklistCard({ S }) {
  const nav = useNavigate()
  const d = todayISO()
  const vit = useVitalsDay(d)
  const health = Number(vit.steps) || 0
  // Weighty: what the watch measured (Health Connect, lib/vitals.js), as lines to read, not to tick.
  const garmin = [
    vit.sleepMin > 0 && ['bed', t('Sleep'), Math.floor(vit.sleepMin / 60) + 'h' + String(Math.round(vit.sleepMin % 60)).padStart(2, '0')],
    vit.rhr > 0 && ['heart', t('Resting heart rate'), fmtNum(Math.round(vit.rhr)) + ' bpm'],
    vit.hrv > 0 && ['gauge', t('HRV'), fmtNum(Math.round(vit.hrv)) + ' ms'],
    vit.kcal > 0 && ['flame', t('Active calories'), fmtNum(vit.kcal) + ' kcal'],
  ].filter(Boolean)
  const items = checklistOn(S, d, { nutrition: isOn(S, 'nutrition'), healthSteps: health })
  const done = items.filter(x => x.done).length
  const label = x => x.kind === 'train' ? t('Train')
    : x.kind === 'rest' ? t('Active rest: {0}', t(x.rest.name).toLowerCase())
    : x.kind === 'protein' ? t('Protein: {0} of {1} g', fmtNum(x.have), fmtNum(x.goal))
    : x.kind === 'water' ? t('Water: {0} of {1} ml', fmtNum(x.have), fmtNum(x.goal))
    : x.kind === 'supps' ? t('Supplements: {0} of {1}', x.have, x.goal)
    : x.kind === 'steps' ? t('Steps: {0} of {1}', fmtNum(x.have), fmtNum(x.goal))
    : x.name
  const tap = x => {
    if (x.kind === 'train') nav('/train/today')
    else if (x.kind === 'rest') {
      if (x.done) return
      update(s => { s.activities = withActivity(s.activities, uid(), { d, sport: x.rest.sport, min: x.rest.min, at: Date.now(), title: t(x.rest.name), src: 'manual' }) })
      toast(t('Active rest logged'))
    } else if (x.kind === 'steps') openSheet(close => <StepsSheet d={d} health={health} close={close} />)
    else if (x.kind === 'habit') update(s => { s.habitLog = withHabitDone(s.habitLog, d, x.hid, !x.done) })
    else nav('/nutrition')
  }
  return <div className="card">
    <CardHead icon="checkCircle" tint="var(--green)" title={t('Today’s checklist')} sub={t('{0} of {1} done', done, items.length)}
      action={<Button size="sm" variant="ghost" icon="pencil" onClick={() => openSheet(close => <EditSheet close={close} />)} aria-label={t('Edit the checklist')} />} />
    <div className="sect-b">{items.map(x => <button key={x.id} type="button" className={'ck-row' + (x.done ? ' on' : '')} onClick={() => tap(x)} aria-pressed={x.done}>
      <span className="ck-check"><Icon name={x.done ? 'checkCircle' : ICON[x.kind]} /></span>
      <span className="grow"><span className="tt">{label(x)}</span></span>
    </button>)}</div>
    {garmin.length > 0 && <div className="sect-b ck-vitals">{garmin.map(([icon, label, value]) => <div key={label} className="ck-row ck-vital">
      <span className="ck-check"><Icon name={icon} /></span>
      <span className="grow"><span className="tt">{label}</span></span>
      <span className="ck-val">{value}</span>
    </div>)}</div>}
    {stepGoalOf(S) === 0 && <Button size="sm" variant="ghost" icon="steps" onClick={() => openSheet(close => <StepsSheet d={d} health={health} close={close} />)}>{t('Add a step goal')}</Button>}
  </div>
}
