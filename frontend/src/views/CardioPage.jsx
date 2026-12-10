import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtNum, fmtDate, todayISO, uid } from '../lib/format.js'
import {
  KINDS, KIND_LABEL, KIND_ICON, SECTION_TINT, KIND_SPORTS, KIND_GOAL,
  cardioTabsOf, cardioKindsShown, withCardioTab, trimGoneCardio, sessionDay,
} from '../lib/training-menu.js'
import { activitiesOf, withActivity } from '../lib/activities.js'
import {
  plansOfKind, planProgress, startPlan, setCardioPlan, markSession, stepText, maxHrOf, zoneBpm, ZONE_NAME, MAX_HR_MIN, MAX_HR_MAX,
} from '../lib/cardio-plans.js'
import {
  cardioWeekTotals, cardioGoalsOf, withCardioGoals, goalValue, shownUnit, toShown, fromShown, STEP, suggestedShown, GOAL_MAX,
} from '../lib/cardio-goals.js'
import { zonesText } from '../lib/hr-zones.js'
import { ActivityRow } from '../components/ActivitySheet.jsx'
import Icon from '../components/Icon.jsx'
import CardHead from '../components/CardHead.jsx'
import { Button, NumberField, Stepper, Switch } from '../components/ui.jsx'

// Weighty's Cardio page (December 2026): a chip per modality (run, swim, ride, row, walk) in the
// order you set, each its own page; "Mine" holds the plans you follow and the workouts you made.
// A modality's page: log a session (time and distance), the week against last week and your goal,
// eight weeks as bars, its plans by heart-rate zone, and its sessions. Sessions from a Garmin come
// in through Health Connect (lib/health-sync.js) with their time in each zone.

const update = fn => useStore.getState().update(fn)
const toast = m => useUI.getState().toast(m)
const openSheet = r => useUI.getState().openSheet(r)

// Swimming and rowing are counted in metres, the rest in km (or miles next to lb).
const METRES = new Set(['swim', 'row'])
const MI = 1.609344
const distUnit = (S, kind) => (METRES.has(kind) ? 'm' : S?.unit === 'lb' ? 'mi' : 'km')
const kmToShown = (km, u) => (u === 'm' ? Math.round(km * 1000) : u === 'mi' ? Math.round(km / MI * 100) / 100 : Math.round(km * 100) / 100)
const shownToKm = (v, u) => (u === 'm' ? v / 1000 : u === 'mi' ? v * MI : v)
const distLabel = (km, u) => (u === 'm' ? t('{0} m', fmtNum(kmToShown(km, u))) : u === 'mi' ? t('{0} mi', fmtNum(Math.round(km / MI * 10) / 10)) : t('{0} km', fmtNum(Math.round(km * 10) / 10)))
const SPORT = { run: 'run', swim: 'swim', ride: 'ride', row: 'row', walk: 'hike' }

/* ------------------------------------------------------------------ log ---- */

function LogSheet({ kind, plan = null, session = null, close }) {
  const S = useStore(s => s.S)
  const u = distUnit(S, kind)
  const [min, setMin] = useState(session?.min || 30)
  const [dist, setDist] = useState(null)
  const [day, setDay] = useState(0)
  const d = day === 0 ? todayISO() : (() => { const x = new Date(); x.setDate(x.getDate() - 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') })()
  const save = () => {
    if (!(min >= 1)) return
    const km = dist > 0 ? shownToKm(dist, u) : 0
    update(s => {
      s.activities = withActivity(s.activities, 'm' + uid(), {
        d, sport: SPORT[kind], min, ...(km > 0 ? { km } : {}), at: Date.now(), src: 'manual',
        title: session ? t(session.title) : t(KIND_LABEL[kind]),
      })
      if (plan && session) markSession(s, kind, session.key, d)
    })
    close()
    toast(session ? t('Session done. On to the next one.') : t('Saved'))
  }
  return <>
    <h3>{session ? t(session.title) : t('Log a session')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>{t(KIND_LABEL[kind])}{plan ? ' · ' + t(plan.name) : ''}</div>
    <div className="chips fit" style={{ marginBottom: 12 }}>
      {[t('Today'), t('Yesterday')].map((l, i) => <button key={i} type="button" aria-pressed={day === i} className={'chip nocap' + (day === i ? ' on' : '')} onClick={() => setDay(i)}>{l}</button>)}
    </div>
    <div className="row tm-amount">
      <span>{t('Duration')}</span>
      <Stepper value={min} min={1} max={600} step={5} decimal={false} onChange={setMin} unit={t('min')} ariaLabel={t('Duration')} />
    </div>
    <div className="row tm-amount">
      <span>{t('Distance')}</span>
      <NumberField value={dist} nullable decimal={u !== 'm'} onChange={setDist} aria-label={t('Distance')} placeholder={u} className="input tm-km" />
    </div>
    <div style={{ height: 8 }} />
    <Button variant="primary" icon="check" onClick={save} disabled={!(min >= 1)}>{t('Save')}</Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" onClick={close}>{t('Cancel')}</Button>
  </>
}
export const cardioLogSheet = opts => openSheet(close => <LogSheet {...opts} close={close} />)

/* --------------------------------------------------------------- a session ---- */

function ZoneKey({ steps, maxHr }) {
  const zs = [...new Set(steps.map(x => x.z).filter(Boolean))].sort()
  if (!zs.length) return null
  return <div className="small dim tm-zones">{zs.map(z => { const b = zoneBpm(z, maxHr); return 'Z' + z + ' ' + t(ZONE_NAME[z]) + (b ? ' ' + b[0] + '–' + b[1] : '') }).join(' · ')}{maxHr ? ' bpm' : ''}</div>
}

function SessionSheet({ kind, plan, session, done, close }) {
  const maxHr = useStore(s => maxHrOf(s.S))
  const undo = () => { update(s => { markSession(s, kind, session.key, null) }); close() }
  return <>
    <h3>{t(session.title)}</h3>
    <div className="muted small" style={{ marginBottom: 10 }}>{t(plan.name)} · {t('Week {0}, session {1}', session.week, session.n)} · {t('{0} min', session.min)}</div>
    <div className="wod-steps tm-plan-steps">{session.steps.map((x, i) => <span key={i} className={'wod-step wod-s-' + x.kind}>{stepText(x.sec)}{x.z ? ' Z' + x.z : ''}</span>)}</div>
    <ZoneKey steps={session.steps} maxHr={maxHr} />
    <div className="small muted" style={{ margin: '10px 0 14px' }}>{t('Do it with your watch or on the machine, then log it here.')}</div>
    {done
      ? <Button variant="ghost" onClick={undo}>{t('Not done')}</Button>
      : <Button variant="primary" icon="check" onClick={() => { close(); cardioLogSheet({ kind, plan, session }) }}>{t('Log this session')}</Button>}
    <div style={{ height: 8 }} />
    <Button variant="ghost" onClick={close}>{t('Close')}</Button>
  </>
}
export const planSessionSheet = ({ kind, plan, session, done = false }) =>
  openSheet(close => <SessionSheet kind={kind} plan={plan} session={session} done={done} close={close} />)

/* ------------------------------------------------------------------ plans ---- */

/** The maximum heart rate the zones are worked out from (a plain setting, S.maxHr). */
function MaxHrField() {
  const maxHr = useStore(s => maxHrOf(s.S))
  return <>
    <h4 className="sec">{t('Maximum heart rate')}</h4>
    <div className="card" style={{ padding: 12 }}>
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span>{t('Max HR')}</span>
        <Stepper value={maxHr || 190} min={MAX_HR_MIN} max={MAX_HR_MAX} decimal={false} unit="bpm" ariaLabel={t('Maximum heart rate')}
          onChange={v => update(s => { s.maxHr = v })} />
      </label>
      <div className="small dim" style={{ marginTop: 8 }}>{maxHr ? t('Your watch shows it, or use 220 minus your age.') : t('Not set yet. Your watch shows it, or use 220 minus your age.')}</div>
    </div>
  </>
}

function PlanCard({ S, kind, showKind = false }) {
  const pr = planProgress(S, kind)
  const pick = () => openSheet(close => <>
    <h3>{t('Plans')} · {t(KIND_LABEL[kind])}</h3>
    <div className="muted small" style={{ marginBottom: 10 }}>{t('By heart-rate zone, three sessions a week. The sessions show up on Today on their day.')}</div>
    <div className="list">{plansOfKind(kind).map(p => <button key={p.id} type="button" className="item" onClick={() => { update(s => { startPlan(s, p.id, todayISO()) }); close(); toast(t('Plan started. The first session is today.')) }}>
      <span className="lrow-i" style={{ background: 'var(--red)' }}><Icon name={p.zones ? 'heart' : 'flag'} /></span>
      <div className="grow"><div className="tt">{t(p.name)}</div><div className="ss">{t(p.desc)}</div></div>
      <Icon name="chevronRight" className="chev" />
    </button>)}</div>
    <MaxHrField />
    {pr && <><div style={{ height: 10 }} /><Button variant="ghost" className="danger" onClick={() => { update(s => { setCardioPlan(s, kind, null) }); close() }}>{t('Stop the plan')}</Button></>}
    <div style={{ height: 8 }} /><Button variant="ghost" onClick={close}>{t('Cancel')}</Button>
  </>)
  if (!pr) return showKind ? null : <div className="card tap-host hmenu-card">
    <CardHead icon="flag" tint="var(--red)" title={t('Plans')} sub={t('Three levels by heart-rate zone, like a Garmin: beginner, intermediate and advanced.')}
      open={{ onClick: pick }} action={<Icon name="chevronRight" className="chev" />} />
  </div>
  const nx = pr.next
  const day = nx && pr.start ? sessionDay(pr.plan, pr.start, nx) : null
  return <div className="card cp-plan">
    <CardHead icon={showKind ? KIND_ICON[kind] : 'flag'} tint="var(--red)" eyebrow={(showKind ? t(KIND_LABEL[kind]) + ' · ' : '') + t(pr.plan.name)}
      title={nx ? t('Week {0}, session {1}', nx.week, nx.n) : t('Plan finished')}
      sub={t('{0} of {1} sessions done', pr.done, pr.total)} action={<Button size="sm" variant="ghost" icon="pencil" onClick={pick}>{t('Change')}</Button>} />
    <div className="tm-bar" aria-hidden="true"><i style={{ width: (pr.done / pr.total * 100) + '%' }} /></div>
    {nx && <>
      <div className="small" style={{ marginTop: 8 }}><b>{t(nx.title)}</b> · {t('{0} min', nx.min)}{day ? ' · ' + (day <= todayISO() ? t('Today') : fmtDate(day, true)) : ''}</div>
      <div style={{ height: 10 }} />
      <Button variant="primary" icon="list" onClick={() => planSessionSheet({ kind, plan: pr.plan, session: nx })}>{t('See and log')}</Button>
    </>}
  </div>
}

/* ------------------------------------------------------------------- week ---- */

function GoalSheet({ kind, close }) {
  const S = useStore(s => s.S)
  const gk = KIND_GOAL[kind]
  const goals = cardioGoalsOf(S)
  const had = goals.find(g => g.kind === gk) || null
  const [unit, setUnit] = useState(had?.unit || 'km')
  const shown = shownUnit({ kind: gk, unit }, S)
  const [v, setV] = useState(had && had.unit === unit ? toShown(had.v, shown) : suggestedShown(gk, shown))
  const pickUnit = u => { setUnit(u); const su = shownUnit({ kind: gk, unit: u }, S); setV(had && had.unit === u ? toShown(had.v, su) : suggestedShown(gk, su)) }
  const save = list => { update(s => { withCardioGoals(s, list) }); close() }
  const UNIT_NAME = { km: 'Distance', min: 'Time', n: 'Sessions' }
  return <>
    <h3>{t('Weekly goal')} · {t(KIND_LABEL[kind])}</h3>
    <div className="chips fit" style={{ marginBottom: 12 }}>
      {['km', 'min', 'n'].map(u => <button key={u} type="button" aria-pressed={unit === u} className={'chip nocap' + (unit === u ? ' on' : '')} onClick={() => pickUnit(u)}>{t(UNIT_NAME[u])}</button>)}
    </div>
    <div className="row tm-amount">
      <span>{t('Each week')}</span>
      <Stepper value={v} min={STEP[shown]} max={toShown(GOAL_MAX[unit], shown)} step={STEP[shown]} decimal={false} onChange={setV}
        unit={shown === 'n' ? t('sessions') : shown} ariaLabel={t('Weekly goal')} />
    </div>
    <Button variant="primary" onClick={() => save([...goals.filter(g => g.kind !== gk), { kind: gk, unit, v: fromShown(v, shown) }])}>{t('Save')}</Button>
    {had && <><div style={{ height: 8 }} /><Button variant="ghost" className="danger" icon="trash" onClick={() => save(goals.filter(g => g.kind !== gk))}>{t('Remove the goal')}</Button></>}
    <div style={{ height: 8 }} /><Button variant="ghost" onClick={close}>{t('Cancel')}</Button>
  </>
}

const valText = (v, unit, S, kind) => (unit === 'min' ? t('{0} min', Math.round(v)) : unit === 'n' ? String(Math.round(v)) : distLabel(v, distUnit(S, kind)))

function WeekCard({ S, kind }) {
  const gk = KIND_GOAL[kind]
  const weeks = cardioWeekTotals(S, { weeks: 8 })
  const of = (wk, unit) => Number(wk?.by?.[gk]?.[unit]) || 0
  const cur = weeks[weeks.length - 1], prev = weeks[weeks.length - 2]
  const goal = cardioGoalsOf(S).find(g => g.kind === gk) || null
  const unit = goal?.unit || 'min'
  const vals = weeks.map(w => of(w, unit))
  const top = Math.max(...vals, goal?.v || 0, 1)
  const delta = (u) => { const a = of(cur, u), b = of(prev, u); return b ? Math.round((a - b) / b * 100) : null }
  const pct = goal ? Math.min(100, Math.round(goalValue(cur, goal) / goal.v * 100)) : 0
  return <div className="card">
    <CardHead icon="chart" tint="var(--blue)" title={t('This week')}
      action={<Button size="sm" variant="ghost" icon="target" onClick={() => openSheet(close => <GoalSheet kind={kind} close={close} />)}>{goal ? t('Goal') : t('Set a goal')}</Button>} />
    <div className="cp-stats">
      {['min', 'km', 'n'].map(u => { const dl = delta(u); return <div key={u} className="cp-stat">
        <b>{valText(of(cur, u), u, S, kind)}</b>
        <span>{u === 'min' ? t('Time') : u === 'km' ? t('Distance') : t('Sessions')}</span>
        {dl != null && <em className={dl >= 0 ? 'up' : 'down'}>{(dl >= 0 ? '+' : '') + dl + '%'}</em>}
      </div> })}
    </div>
    <div className="small dim" style={{ marginTop: 4 }}>{t('Compared with last week')}</div>
    {goal && <>
      <div className="small" style={{ marginTop: 12 }}><b>{t('Goal')}</b>: {valText(goalValue(cur, goal), unit, S, kind)} / {valText(goal.v, unit, S, kind)} · {pct}%</div>
      <div className="tm-bar" aria-hidden="true"><i style={{ width: pct + '%' }} /></div>
    </>}
    <div className="cp-chart" role="img" aria-label={t('Last 8 weeks')}>
      <div className="cp-bars">
        {vals.map((v, i) => <i key={weeks[i].week} className={i === vals.length - 1 ? 'now' : ''} style={{ height: Math.max(2, Math.round(v / top * 100)) + '%' }} />)}
        {goal && <b className="cp-goal" style={{ bottom: Math.round(goal.v / top * 100) + '%' }} />}
      </div>
      <div className="cp-labels">{weeks.map(w => <span key={w.week}>{Number(w.week.slice(8))}/{Number(w.week.slice(5, 7))}</span>)}</div>
    </div>
    <div className="small dim" style={{ marginTop: 6 }}>{t('Last 8 weeks')} · {unit === 'min' ? t('Time') : unit === 'km' ? t('Distance') : t('Sessions')}</div>
  </div>
}

/* --------------------------------------------------------------- sessions ---- */

function SessionsCard({ S, kind }) {
  const list = activitiesOf(S).filter(a => KIND_SPORTS[kind].includes(a.sport)).slice(0, 12)
  return <div className="card">
    <CardHead icon="clock" tint={SECTION_TINT.cardio} title={t('Your sessions')} sub={list.length ? null : t('Nothing logged yet. Log one, or connect your Garmin through Health Connect.')} />
    {list.length > 0 && <div className="list">{list.map(a => <div key={a.id}>
      <ActivityRow a={a} />
      {a.zones && <div className="small dim cp-zones">{zonesText(a.zones)}</div>}
    </div>)}</div>}
  </div>
}

/* ------------------------------------------------------------------ pages ---- */

function KindPage({ S, kind, nav }) {
  return <>
    <div className="card cp-log">
      <Button variant="primary" icon="plus" onClick={() => cardioLogSheet({ kind })}>{t('Log a session')}</Button>
    </div>
    {(kind === 'run' || kind === 'walk') && <div className="card tap-host hmenu-card">
      <CardHead icon="location" tint="var(--acc)" title={t('GPS run')}
        sub={t('Distance, pace and route')} open={{ onClick: () => nav('/train/gps') }} action={<Icon name="chevronRight" className="chev" />} />
    </div>}
    <WeekCard S={S} kind={kind} />
    <PlanCard S={S} kind={kind} />
    <SessionsCard S={S} kind={kind} />
  </>
}

function MinePage({ S, RoutinesCard, nav }) {
  const kinds = KINDS.cardio.filter(k => planProgress(S, k))
  return <>
    {kinds.length
      ? kinds.map(k => <PlanCard key={k} S={S} kind={k} showKind />)
      : <div className="card"><CardHead icon="flag" tint="var(--red)" title={t('No plan yet')} sub={t('Pick a modality above and start one of its plans.')} /></div>}
    <RoutinesCard S={S} section="cardio" kind={null} nav={nav} />
  </>
}

function ArrangeSheet({ close }) {
  const S = useStore(s => s.S)
  const tabs = cardioTabsOf(S)
  const set = (kind, o) => update(s => { s.cardioTabs = withCardioTab(s, kind, o) })
  return <>
    <h3>{t('Arrange modalities')}</h3>
    <div className="list">{tabs.map((x, i) => <div key={x.kind} className="item cp-arr">
      <Icon name={KIND_ICON[x.kind]} />
      <div className="grow"><div className={'tt' + (x.hidden ? ' dim' : '')}>{t(KIND_LABEL[x.kind])}</div></div>
      <button type="button" className="iconbtn lay-arrow" disabled={i === 0} onClick={() => set(x.kind, { by: -1 })} aria-label={t('Move up')}><Icon name="chevronUp" /></button>
      <button type="button" className="iconbtn lay-arrow" disabled={i === tabs.length - 1} onClick={() => set(x.kind, { by: 1 })} aria-label={t('Move down')}><Icon name="chevronDown" /></button>
      <Switch checked={!x.hidden} onChange={on => set(x.kind, { hide: !on })} aria-label={t('Show') + ' ' + t(KIND_LABEL[x.kind])} />
    </div>)}</div>
    <div style={{ height: 10 }} />
    <Button variant="primary" onClick={close}>{t('Done')}</Button>
  </>
}

/** The Cardio page: the modality chips and the page of the one picked. */
export default function CardioPage({ S, nav, RoutinesCard }) {
  const shown = cardioKindsShown(S)
  const [kind, setKind] = useState(null)
  const k = kind && shown.includes(kind) ? kind : null
  useEffect(() => { const st = useStore.getState(); if (trimGoneCardio(JSON.parse(JSON.stringify(st.S || {})))) st.update(s => { trimGoneCardio(s) }) }, [])
  return <>
    <div className="chips tm-kinds" role="radiogroup" aria-label={t('Modality')}>
      <button type="button" role="radio" aria-checked={!k} className={'chip nocap' + (!k ? ' on' : '')} onClick={() => setKind(null)}>{t('Mine')}</button>
      {shown.map(x => <button key={x} type="button" role="radio" aria-checked={k === x}
        className={'chip nocap ichip' + (k === x ? ' on' : '')} onClick={() => setKind(x)}><Icon name={KIND_ICON[x]} />{t(KIND_LABEL[x])}</button>)}
      <button type="button" className="chip nocap ichip cp-arrange" onClick={() => openSheet(close => <ArrangeSheet close={close} />)} aria-label={t('Arrange modalities')}><Icon name="slider" /></button>
    </div>
    {k ? <KindPage key={k} S={S} kind={k} nav={nav} /> : <MinePage S={S} RoutinesCard={RoutinesCard} nav={nav} />}
  </>
}
