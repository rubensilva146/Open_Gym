import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, useLang } from '../lib/i18n.js'
import { fmtDate, fmtNum, todayISO, uid, exerciseNameText } from '../lib/format.js'
import { exOr } from '../lib/exercises.js'
import { e1rmSeries } from '../lib/onerm.js'
import { withStamped } from '../lib/nutrition.js'
import {
  mainLifts, trendOf, nextTarget, predict, weeklyTonnage, monthTonnage, relativeStrength,
  strengthTimeline, liftGoalsOf, goalStatus, milestones,
} from '../lib/progress.js'
import Icon from '../components/Icon.jsx'
import CardHead from '../components/CardHead.jsx'
import LineChart from '../components/LineChart.jsx'
import { Button, NumberField, Row, SelectRow } from '../components/ui.jsx'
import { confirmSheet } from '../sheets.jsx'
import './Progress.css'

// Strength progress (lib/progress.js, docs/WEIGHTY_ROADMAP.md phase 4): the main lifts with their
// trend and the next round number, lift goals with a date, tonnage by week, the timeline of round
// numbers and quiet milestones. From Profile → More.

const update = fn => useStore.getState().update(fn)
const openSheet = r => useUI.getState().openSheet(r)
const nameOf = id => exerciseNameText(exOr(id))
const STATE_LABEL = { done: 'Reached', ontrack: 'On track', behind: 'Behind', late: 'Date passed', nodata: 'No sessions yet' }
const LIFT_LABEL = { bench: 'Bench press', squat: 'Squat', deadlift: 'Deadlift' }

function GoalEditor({ lifts, unit, close }) {
  const [ex, setEx] = useState(lifts[0] || '')
  const [w, setW] = useState(() => { const s = e1rmSeries(useStore.getState().S, lifts[0] || ''); return s.length ? nextTarget(Math.max(...s.map(p => p.y)), unit) : 100 })
  const [by, setBy] = useState(() => { const d = new Date(); d.setMonth(d.getMonth() + 3); return d.toISOString().slice(0, 10) })
  const save = () => {
    if (!ex || !(w > 0) || !by) return
    update(s => { s.liftGoals = withStamped(s.liftGoals, uid(), { ex, w: Number(w), by }) })
    close()
  }
  return <>
    <h3>{t('New goal')}</h3>
    <div className="sect-b">
      <SelectRow icon="dumbbell" title={t('Exercise')} value={ex} onChange={setEx} options={lifts.map(id => ({ value: id, label: nameOf(id) }))} />
    </div>
    <div className="pg-form">
      <label className="pg-field"><span>{t('Estimated 1RM')}</span>
        <span className="measure-input"><NumberField value={w} onChange={setW} aria-label={t('Estimated 1RM')} /><i>{unit}</i></span></label>
      <label className="pg-field"><span>{t('By')}</span>
        <input type="date" className="timef" value={by} min={todayISO()} onChange={e => setBy(e.target.value)} aria-label={t('By')} /></label>
    </div>
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
  </>
}

export default function Progress() {
  useLang()
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const unit = S.unit || 'kg'
  const now = Date.now()
  const lifts = useMemo(() => mainLifts(S, 5), [S.workouts]) // eslint-disable-line react-hooks/exhaustive-deps
  const allLifts = useMemo(() => mainLifts(S, 30), [S.workouts]) // eslint-disable-line react-hooks/exhaustive-deps
  const weeks = weeklyTonnage(S, { weeks: 12 })
  const month = monthTonnage(S)
  const maxW = Math.max(1, ...weeks.map(w => w.v))
  const timeline = strengthTimeline(S, lifts, unit, 12)
  const goals = liftGoalsOf(S)
  const ms = milestones(S)
  const wt = v => fmtNum(Math.round(v * 10) / 10) + ' ' + unit
  const big = v => (v >= 10000 ? fmtNum(Math.round(v / 100) / 10) + ' t' : fmtNum(v) + ' ' + unit)
  const msLabel = m => m.kind === 'workouts' ? (m.n === 1 ? t('First workout') : t('{0} workouts logged', fmtNum(m.n)))
    : m.kind === 'tonnage' ? t('{0} lifted in all', big(m.n))
    : m.kind === 'bw' ? t('{0} at {1}× body weight', t(LIFT_LABEL[m.lift]), fmtNum(m.n))
    : t('{0} km of cardio', fmtNum(m.n))
  const dropGoal = g => confirmSheet({ title: t('Delete this goal?'), confirmText: t('Delete'), danger: true,
    onConfirm: () => update(s => { s.liftGoals = withStamped(s.liftGoals, g.id, null) }) })

  return <div className="narrow pg-page">
    <div className="hdr">
      <button className="iconbtn" data-back="/stats" onClick={() => nav('/stats')} aria-label={t('Profile')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginInlineStart: 12 }}><h1>{t('Strength progress')}</h1><div className="sub">{t('Trends, predictions, goals and milestones.')}</div></div>
    </div>

    {!lifts.length && <div className="card"><div className="empty small">{t('Log a lift in two sessions and its trend shows here.')}</div></div>}

    {lifts.map(id => {
      const series = e1rmSeries(S, id)
      const best = Math.max(...series.map(p => p.y))
      const tr = trendOf(series, now)
      // The next round number above where the lift stands now, the trend line included.
      const target = nextTarget(Math.max(best, tr ? tr.current : 0), unit)
      const pr = predict(series, target, now)
      const rel = relativeStrength(S, series, now)
      return <div className="card" key={id}>
        <CardHead icon="dumbbell" tint="var(--orange)" title={nameOf(id)} sub={t('Best estimated 1RM: {0}', wt(best))} />
        <div className="chart"><LineChart points={series.map(p => ({ t: p.t, y: p.y, d: p.d }))} h={90} unit={unit} axes={false} ariaLabel={t('Estimated 1RM')} /></div>
        <div className="pg-lines small">
          <div><Icon name="chartLine" />{tr ? t('Last 8 weeks: {0} a week', (tr.perWeek > 0 ? '+' : '') + wt(tr.perWeek)) : t('Not enough sessions in the last 8 weeks for a trend.')}</div>
          {pr && pr.weeks > 0 && <div><Icon name="target" />{t('At this pace, {0} around {1}.', wt(target), fmtDate(pr.d, true))}</div>}
          {rel && <div><Icon name="scale" />{rel.before != null ? t('{0}× your body weight (3 months ago {1}×)', fmtNum(rel.now), fmtNum(rel.before)) : t('{0}× your body weight', fmtNum(rel.now))}</div>}
        </div>
      </div>
    })}

    <div className="card">
      <CardHead icon="flag" tint="var(--blue)" title={t('Goals')} sub={t('A lift, a weight and a date.')}
        action={allLifts.length ? <Button size="sm" icon="plus" onClick={() => openSheet(close => <GoalEditor lifts={allLifts} unit={unit} close={close} />)}>{t('New goal')}</Button> : null} />
      {goals.length ? <div className="sect-b">{goals.map(g => {
        const st = goalStatus(S, g, now)
        return <Row key={g.id} title={nameOf(g.ex) + ' · ' + wt(g.w)}
          subtitle={[t(STATE_LABEL[st.state]), st.state !== 'done' && st.daysLeft >= 0 ? t('Days left: {0}', st.daysLeft) : null,
            st.needPerWeek != null && st.state !== 'done' ? t('needs {0} a week', '+' + wt(st.needPerWeek)) : null].filter(Boolean).join(' · ')}
          value={Math.round(st.pct * 100) + '%'} onClick={() => dropGoal(g)} />
      })}</div> : <div className="muted small">{t('Set a weight to reach by a date, and see if your pace gets you there.')}</div>}
    </div>

    <div className="card">
      <CardHead icon="chart" tint="var(--green)" title={t('Tonnage')} sub={t('This month {0}, last month {1}', big(month.now), big(month.before))} />
      <div className="pg-bars" role="img" aria-label={t('Volume lifted per week')}>
        {weeks.map(w => <div key={w.ws} className="pg-bar" title={fmtDate(w.ws, true) + ': ' + big(w.v)}><i style={{ height: Math.max(2, w.v / maxW * 100) + '%' }} /></div>)}
      </div>
      <div className="muted small">{t('Weight × reps, week by week, the last 12 weeks.')}</div>
    </div>

    {timeline.length > 0 && <div className="card">
      <CardHead icon="history" tint="var(--indigo)" title={t('Strength timeline')} />
      <div className="sect-b">{timeline.map((e, i) => <Row key={i} icon={e.first ? 'flag' : 'trophy'} title={nameOf(e.ex)}
        subtitle={fmtDate(e.d, true)} value={e.first ? t('Start: {0}', wt(e.w)) : wt(e.w)} />)}</div>
    </div>}

    <div className="card">
      <CardHead icon="medal" tint="var(--yellow)" title={t('Milestones')} sub={t('{0} of {1}', ms.filter(m => m.done).length, ms.length)} />
      <div className="pg-ms">{ms.map(m => <div key={m.id} className={'pg-m' + (m.done ? ' on' : '')}>
        <Icon name={m.done ? 'checkCircle' : 'dot'} />
        <span className="grow">{msLabel(m)}</span>
        {m.d && <span className="muted">{fmtDate(m.d, true)}</span>}
      </div>)}</div>
    </div>
  </div>
}
