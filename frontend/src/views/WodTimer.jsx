import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, useLang } from '../lib/i18n.js'
import { todayISO, uid } from '../lib/format.js'
import { beep, unlock, vibrate } from '../lib/sound.js'
import { useWakeLock } from '../lib/wakelock.js'
import { WOD_MODES, cleanWod, stateAt, cuesBetween, roundsOf, totalOf, clockText, minutesOf, PREP } from '../lib/wod-timer.js'
import { LIBRARY, LIBRARY_TAGS, TAG_LABEL, libraryItem } from '../lib/wod-library.js'
import { planById, sessionsOf, sessionTimer, markSession, stepText, ZONE_NAME, zoneBpm, maxHrOf } from '../lib/cardio-plans.js'
import { PARTS, splitsOf, bestOf } from '../lib/hyrox.js'
import { withActivity, SPORT_LABEL } from '../lib/activities.js'
import { withStamped } from '../lib/nutrition.js'
import Icon from '../components/Icon.jsx'
import { Button, Row, Stepper } from '../components/ui.jsx'
import './WodTimer.css'

// The timer (lib/wod-timer.js): EMOM, AMRAP, Tabata, For Time and running intervals on a clock of
// its own, ready-made sessions (lib/wod-library.js), a cardio plan's session (lib/cardio-plans.js)
// and a Hyrox race with splits (lib/hyrox.js). From the Strength and Cardio folders
// (views/TrainingMenu.jsx). The last setup is kept on this device.

const KEY = 'weighty_wod'
const MODE_LABEL = { emom: 'EMOM', amrap: 'AMRAP', tabata: 'Tabata', fortime: 'For Time', intervals: 'Intervals', hyrox: 'Hyrox' }
const HELP = {
  emom: 'A new round at the top of every interval. What is left of it is your rest.',
  amrap: 'As many rounds as you can before the time is up. Tap Round done at the end of each one.',
  tabata: 'Work, rest, repeat. The classic is 20 seconds on, 10 off, 8 times.',
  fortime: 'The clock counts up until you finish. Tap Finish when you are done.',
  intervals: 'An easy warm-up, fast and easy in turn, then an easy cool-down. For running, rowing, the bike, stairs or the rope.',
  hyrox: '8 × 1 km running, each followed by a station. Tap at the end of each part for your splits.',
}
const PHASE = { prep: 'Get ready', work: 'Work', rest: 'Rest', warm: 'Warm-up', cool: 'Cool-down', done: 'Done' }
const zoneText = (z, maxHr) => { const b = zoneBpm(z, maxHr); return t('Zone {0}', z) + ' · ' + t(ZONE_NAME[z]) + (b ? ' · ' + b[0] + '–' + b[1] + ' bpm' : '') }
const STEP_LABEL = { warm: 'Warm-up', work: 'Fast', rest: 'Easy', cool: 'Cool-down' }

const update = fn => useStore.getState().update(fn)
const toast = m => useUI.getState().toast(m)
const load = () => { try { const c = JSON.parse(localStorage.getItem(KEY) || '{}'); return c.mode === 'hyrox' ? c : cleanWod(c) } catch { return cleanWod() } }
const keep = cfg => { try { localStorage.setItem(KEY, JSON.stringify(cfg)) } catch { /* private mode */ } }

function play(cue) {
  if (cue === 'count') { beep(true, 660, 0.12); vibrate(60) }
  else if (cue === 'go') { beep(true, 990, 0.4); vibrate([120, 60, 120]) }
  else if (cue === 'rest') { beep(true, 440, 0.4); vibrate(200) }
  else if (cue === 'end') { beep(true, 990, 0.25); beep(true, 990, 0.25, 0.35); beep(true, 1320, 0.5, 0.7); vibrate([200, 100, 200, 100, 400]) }
}

/** The config a link asks for: ?preset=<library id> or ?plan=<plan id>:<week>-<session>. */
function fromLink(params) {
  const preset = libraryItem(params.get('preset'))
  if (preset) return preset.race ? { mode: 'hyrox' } : cleanWod({ ...preset.cfg, ...(preset.sport ? { sport: preset.sport } : {}), title: preset.name })
  const [pid, key] = String(params.get('plan') || '').split(':')
  const plan = planById(pid)
  const s = plan && sessionsOf(plan).find(x => x.key === key)
  return s ? cleanWod(sessionTimer(plan, s)) : null
}

export default function WodTimer() {
  useLang()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const back = params.get('from') === 'cardio' ? '/train/cardio' : '/train/strength'
  const [cfg, setCfg] = useState(() => fromLink(params) || load())
  const choose = c => { const next = c.mode === 'hyrox' ? { mode: 'hyrox' } : cleanWod(c); setCfg(next); keep(next); window.scrollTo(0, 0) }

  return <div className="narrow wod-page">
    <div className="hdr">
      <button className="iconbtn" data-back={back} onClick={() => nav(back)} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginInlineStart: 12 }}><h1>{t('Timer')}</h1><div className="sub">{t('WODs, intervals and Hyrox')}</div></div>
    </div>
    {cfg.mode === 'hyrox' ? <HyroxRace onMode={choose} /> : <Clock key={JSON.stringify(cfg)} cfg={cfg} onMode={choose} />}
  </div>
}

function ModeChips({ mode, onMode }) {
  return <div className="chips wod-modes" role="radiogroup" aria-label={t('Timer')}>
    {[...WOD_MODES, 'hyrox'].map(m => <button key={m} type="button" role="radio" aria-checked={mode === m}
      className={'chip nocap' + (mode === m ? ' on' : '')} onClick={() => onMode({ mode: m })}>{t(MODE_LABEL[m])}</button>)}
  </div>
}

function Library({ onPick }) {
  return <>
    {LIBRARY_TAGS.map(tag => <div key={tag}>
      <h4 className="sec">{t(TAG_LABEL[tag])}</h4>
      <div className="sect-b">{LIBRARY.filter(x => x.tag === tag).map(x => <Row key={x.id} title={t(x.name)} subtitle={t(x.desc)} accessory="chevron"
        onClick={() => onPick(x.race ? { mode: 'hyrox' } : { ...x.cfg, ...(x.sport ? { sport: x.sport } : {}), title: x.name })} />)}</div>
    </div>)}
  </>
}

function Clock({ cfg, onMode }) {
  // run: { start, pausedAt, paused } in ms; null before Start
  const [run, setRun] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [rounds, setRounds] = useState(0)
  const [finished, setFinished] = useState(null)   // For Time: the seconds when Finish was tapped
  const [logged, setLogged] = useState(false)
  const heard = useRef(0)

  const ms = run ? (run.pausedAt || now) - run.start - run.paused : 0
  const st = stateAt(cfg, ms)
  const over = st.done || finished != null
  const running = !!run && !run.pausedAt && !over
  useWakeLock(running)

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [running])

  useEffect(() => {
    if (!run) return
    for (const c of cuesBetween(cfg, heard.current, ms)) play(c)
    heard.current = Math.max(heard.current, ms)
  }, [ms]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = patch => onMode({ ...cfg, ...patch })
  const start = () => { unlock(true); heard.current = 0; setRounds(0); setFinished(null); setLogged(false); setNow(Date.now()); setRun({ start: Date.now(), pausedAt: null, paused: 0 }) }
  const pause = () => setRun(r => ({ ...r, pausedAt: Date.now() }))
  const resume = () => { setNow(Date.now()); setRun(r => ({ ...r, paused: r.paused + (Date.now() - r.pausedAt), pausedAt: null })) }
  const reset = () => { setRun(null); setRounds(0); setFinished(null); heard.current = 0 }
  const finish = () => { setFinished(st.elapsed); play('end') }
  // A finished session goes into the day's activities; a plan's session is ticked off too.
  const log = () => {
    const sport = SPORT_LABEL[cfg.sport] ? cfg.sport : cfg.mode === 'intervals' ? 'run' : 'other'
    const min = finished != null ? Math.max(1, Math.round(finished / 60)) : minutesOf(cfg)
    const d = todayISO()
    update(s => {
      s.activities = withActivity(s.activities, uid(), { d, sport, min, at: Date.now(), title: cfg.title ? t(cfg.title) : t(MODE_LABEL[cfg.mode] || 'Timer'), src: 'manual' })
      if (cfg.plan) { const [pid, key] = cfg.plan.split(':'); const p = planById(pid); if (p) markSession(s, p.kind, key, d) }
    })
    setLogged(true)
    toast(cfg.plan ? t('Session done. On to the next one.') : t('Saved to today'))
  }

  const total = roundsOf(cfg)
  const big = cfg.mode === 'fortime' && st.kind === 'work' ? clockText(finished ?? st.elapsed) : clockText(st.left)
  const phase = finished != null ? 'done' : st.kind
  const phaseLabel = (cfg.mode === 'intervals' || cfg.mode === 'steps') && STEP_LABEL[phase] ? STEP_LABEL[phase] : PHASE[phase]
  const preset = cfg.mode === 'steps' || !!cfg.title
  const maxHr = useStore(s => maxHrOf(s.S))

  if (!run) return <>
    {preset ? <div className="card wod-setup">
      <div className="wod-title">{t(cfg.title || 'Session')}</div>
      {cfg.mode === 'steps' && <div className="wod-steps">{cfg.steps.map((x, i) => <span key={i} className={'wod-step wod-s-' + x.kind}>{stepText(x.sec)} {x.z ? 'Z' + x.z : t(STEP_LABEL[x.kind])}</span>)}</div>}
      {cfg.mode !== 'steps' && <div className="muted small">{t(MODE_LABEL[cfg.mode])}</div>}
      <div className="muted small">{t('Total {0}, with {1} seconds to get ready.', clockText(totalOf(cfg)), PREP)}</div>
    </div> : <>
      <ModeChips mode={cfg.mode} onMode={onMode} />
      <div className="muted small wod-help">{t(HELP[cfg.mode])}</div>
      <div className="card wod-setup">
        {cfg.mode === 'emom' && <>
          <label className="wod-field"><span>{t('Every')}</span><Stepper value={cfg.every} min={10} max={600} step={5} decimal={false} onChange={v => set({ every: v })} unit={t('sec')} ariaLabel={t('Every')} /></label>
          <label className="wod-field"><span>{t('Rounds')}</span><Stepper value={cfg.count} min={1} max={99} decimal={false} onChange={v => set({ count: v })} ariaLabel={t('Rounds')} /></label>
        </>}
        {(cfg.mode === 'tabata' || cfg.mode === 'intervals') && <>
          {cfg.mode === 'intervals' && <label className="wod-field"><span>{t('Warm-up')}</span><Stepper value={cfg.warm} min={0} max={30} decimal={false} onChange={v => set({ warm: v })} unit={t('min')} ariaLabel={t('Warm-up')} /></label>}
          <label className="wod-field"><span>{cfg.mode === 'intervals' ? t('Fast') : t('Work')}</span><Stepper value={cfg.work} min={5} max={1800} step={cfg.mode === 'intervals' ? 15 : 5} decimal={false} onChange={v => set({ work: v })} unit={t('sec')} ariaLabel={t('Work')} /></label>
          <label className="wod-field"><span>{cfg.mode === 'intervals' ? t('Easy') : t('Rest')}</span><Stepper value={cfg.rest} min={0} max={1800} step={cfg.mode === 'intervals' ? 15 : 5} decimal={false} onChange={v => set({ rest: v })} unit={t('sec')} ariaLabel={t('Rest')} /></label>
          <label className="wod-field"><span>{t('Rounds')}</span><Stepper value={cfg.rounds} min={1} max={99} decimal={false} onChange={v => set({ rounds: v })} ariaLabel={t('Rounds')} /></label>
          {cfg.mode === 'intervals' && <label className="wod-field"><span>{t('Cool-down')}</span><Stepper value={cfg.cool} min={0} max={30} decimal={false} onChange={v => set({ cool: v })} unit={t('min')} ariaLabel={t('Cool-down')} /></label>}
        </>}
        {(cfg.mode === 'amrap' || cfg.mode === 'fortime') &&
          <label className="wod-field"><span>{cfg.mode === 'amrap' ? t('Time') : t('Time cap')}</span><Stepper value={Math.round(cfg.cap / 60)} min={1} max={120} decimal={false} onChange={v => set({ cap: v * 60 })} unit={t('min')} ariaLabel={t('Minutes')} /></label>}
        <div className="muted small">{t('Total {0}, with {1} seconds to get ready.', clockText(totalOf(cfg)), PREP)}</div>
      </div>
    </>}
    <Button variant="primary" icon="play" onClick={start}>{t('Start')}</Button>
    {preset && <><div style={{ height: 8 }} /><Button variant="ghost" onClick={() => onMode({ mode: cfg.mode === 'steps' ? 'intervals' : cfg.mode })}>{t('Other timers')}</Button></>}
    <h3 className="wod-lib-h">{t('Ready-made')}</h3>
    <Library onPick={onMode} />
  </>

  return <>
    <div className={'wod-clock wod-' + phase} role="timer" aria-live="off">
      <div className="wod-phase">{t(phaseLabel)}</div>
      {/* A plan's step says its heart-rate zone, with the beats when the maximum is set. */}
      {st.z && !over && <div className="wod-zone">{zoneText(st.z, maxHr)}</div>}
      <div className="wod-time">{over && cfg.mode !== 'fortime' ? clockText(st.elapsed) : big}</div>
      {total > 1 && st.round > 0 && <div className="wod-round">{t('Round {0} of {1}', st.round, total)}</div>}
      {cfg.mode === 'amrap' && <div className="wod-round">{t('Rounds: {0}', rounds)}</div>}
      {cfg.mode === 'fortime' && finished != null && <div className="wod-round">{t('Your time: {0}', clockText(finished))}</div>}
    </div>
    {cfg.mode === 'amrap' && st.kind === 'work' && <Button className="wod-plus" icon="plus" onClick={() => { setRounds(n => n + 1); vibrate(40) }}>{t('Round done')}</Button>}
    {cfg.mode === 'fortime' && st.kind === 'work' && finished == null && <Button className="wod-plus" icon="flag" onClick={finish}>{t('Finish')}</Button>}
    {over && !logged && <Button className="wod-plus" variant="primary" icon="check" onClick={log}>{t('Save to today')}</Button>}
    <div className="wod-ctl">
      {!over && (run.pausedAt
        ? <Button variant="primary" icon="play" onClick={resume}>{t('Resume')}</Button>
        : <Button icon="pause" onClick={pause}>{t('Pause')}</Button>)}
      <Button variant={over ? 'plain' : 'ghost'} icon="reset" onClick={reset}>{over ? t('New timer') : t('Reset')}</Button>
    </div>
  </>
}

/** A Hyrox race: one clock from the start, a tap at the end of each of the sixteen parts. */
function HyroxRace({ onMode }) {
  const S = useStore(s => s.S)
  const best = bestOf(S)
  const [start, setStart] = useState(null)
  const [laps, setLaps] = useState([])
  const [now, setNow] = useState(Date.now())
  const [saved, setSaved] = useState(false)
  const done = laps.length === PARTS.length
  const running = start != null && !done
  useWakeLock(running)
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [running])
  const el = start == null ? 0 : (done ? laps[laps.length - 1] : now - start)
  const splits = splitsOf(laps)
  const part = PARTS[Math.min(laps.length, PARTS.length - 1)]
  const partName = p => (p.kind === 'run' ? t('Run {0}', p.n) : t(p.name))
  const go = () => { unlock(true); play('go'); setLaps([]); setSaved(false); setNow(Date.now()); setStart(Date.now()) }
  const lap = () => {
    const at = Date.now() - start
    setLaps(l => [...l, at])
    play(laps.length + 1 === PARTS.length ? 'end' : 'go')
  }
  const undo = () => setLaps(l => l.slice(0, -1))
  const save = () => {
    const total = Math.round(laps[laps.length - 1] / 1000)
    const d = todayISO()
    update(s => {
      s.hyroxRuns = withStamped(s.hyroxRuns, uid(), { d, splits })
      s.activities = withActivity(s.activities, uid(), { d, sport: 'hyrox', min: Math.max(1, Math.round(total / 60)), km: 8, at: Date.now(), title: 'Hyrox', src: 'manual' })
    })
    setSaved(true)
    toast(best.total == null || total < best.total ? t('New best Hyrox time: {0}', clockText(total)) : t('Saved to today'))
  }
  const diff = (sec, b) => (b == null ? null : (sec <= b ? '−' : '+') + clockText(Math.abs(sec - b)))

  return <>
    {start == null && <>
      <ModeChips mode="hyrox" onMode={onMode} />
      <div className="muted small wod-help">{t(HELP.hyrox)}</div>
      {best.total != null && <div className="muted small wod-help">{t('Your best: {0}', clockText(best.total))}</div>}
    </>}
    <div className={'wod-clock ' + (done ? 'wod-done' : 'wod-work')} role="timer" aria-live="off">
      <div className="wod-phase">{start == null ? 'Hyrox' : done ? t('Done') : partName(part) + ' · ' + part.dist}</div>
      <div className="wod-time">{clockText(el / 1000)}</div>
      {start != null && !done && <div className="wod-round">{t('Part {0} of {1}', laps.length + 1, PARTS.length)} · {clockText((el - (laps[laps.length - 1] || 0)) / 1000)}</div>}
    </div>
    {start == null && <Button variant="primary" icon="play" onClick={go}>{t('Start')}</Button>}
    {running && <Button className="wod-plus" icon="flag" onClick={lap}>{laps.length + 1 === PARTS.length ? t('Finish') : t('{0} done', partName(part))}</Button>}
    {running && laps.length > 0 && <Button variant="ghost" icon="undo" onClick={undo}>{t('Undo last tap')}</Button>}
    {done && !saved && <Button className="wod-plus" variant="primary" icon="check" onClick={save}>{t('Save to today')}</Button>}
    {done && <Button variant="ghost" icon="reset" onClick={() => { setStart(null); setLaps([]) }}>{t('New race')}</Button>}
    <div className="sect-b" style={{ marginTop: 14 }}>{PARTS.map((p, i) => <Row key={i} icon={p.kind === 'run' ? 'figureRun' : 'flame'}
      title={partName(p)} subtitle={p.dist + (best.parts[i] != null ? ' · ' + t('Best {0}', clockText(best.parts[i])) : '')}
      value={splits[i] != null ? clockText(splits[i]) + (diff(splits[i], best.parts[i]) ? ' (' + diff(splits[i], best.parts[i]) + ')' : '') : null} />)}</div>
  </>
}
