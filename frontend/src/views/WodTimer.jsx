import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { t, useLang } from '../lib/i18n.js'
import { beep, unlock, vibrate } from '../lib/sound.js'
import { useWakeLock } from '../lib/wakelock.js'
import { WOD_MODES, cleanWod, stateAt, cuesBetween, roundsOf, totalOf, clockText } from '../lib/wod-timer.js'
import Icon from '../components/Icon.jsx'
import { Button, Segmented, Stepper } from '../components/ui.jsx'
import './WodTimer.css'

// The HIIT / WOD timer (lib/wod-timer.js): EMOM, AMRAP, Tabata and For Time, on a clock of its own,
// from the Strength folder (views/TrainingMenu.jsx). The last setup is kept on this device.

const KEY = 'weighty_wod'
const MODE_LABEL = { emom: 'EMOM', amrap: 'AMRAP', tabata: 'Tabata', fortime: 'For Time' }
const HELP = {
  emom: 'A new round at the top of every interval. What is left of it is your rest.',
  amrap: 'As many rounds as you can before the time is up. Tap Round done at the end of each one.',
  tabata: 'Work, rest, repeat. The classic is 20 seconds on, 10 off, 8 times.',
  fortime: 'The clock counts up until you finish. Tap Finish when you are done.',
}
const PHASE = { prep: 'Get ready', work: 'Work', rest: 'Rest', done: 'Done' }

const load = () => { try { return cleanWod(JSON.parse(localStorage.getItem(KEY) || '{}')) } catch { return cleanWod() } }
const keep = cfg => { try { localStorage.setItem(KEY, JSON.stringify(cfg)) } catch { /* private mode */ } }

function play(cue) {
  if (cue === 'count') { beep(true, 660, 0.12); vibrate(60) }
  else if (cue === 'go') { beep(true, 990, 0.4); vibrate([120, 60, 120]) }
  else if (cue === 'rest') { beep(true, 440, 0.4); vibrate(200) }
  else if (cue === 'end') { beep(true, 990, 0.25); beep(true, 990, 0.25, 0.35); beep(true, 1320, 0.5, 0.7); vibrate([200, 100, 200, 100, 400]) }
}

export default function WodTimer() {
  useLang()
  const nav = useNavigate()
  const [cfg, setCfg] = useState(load)
  // run: { start, pausedAt, paused } in ms; null before Start
  const [run, setRun] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [rounds, setRounds] = useState(0)
  const [finished, setFinished] = useState(null)   // For Time: the seconds when Finish was tapped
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

  const set = patch => { const next = cleanWod({ ...cfg, ...patch }); setCfg(next); keep(next) }
  const start = () => { unlock(true); heard.current = 0; setRounds(0); setFinished(null); setNow(Date.now()); setRun({ start: Date.now(), pausedAt: null, paused: 0 }) }
  const pause = () => setRun(r => ({ ...r, pausedAt: Date.now() }))
  const resume = () => { setNow(Date.now()); setRun(r => ({ ...r, paused: r.paused + (Date.now() - r.pausedAt), pausedAt: null })) }
  const reset = () => { setRun(null); setRounds(0); setFinished(null); heard.current = 0 }
  const finish = () => { setFinished(st.elapsed); play('end') }

  const total = roundsOf(cfg)
  const big = cfg.mode === 'fortime' && st.kind === 'work'
    ? clockText(finished ?? st.elapsed)
    : cfg.mode === 'amrap' && st.kind === 'work' ? clockText(st.left) : clockText(st.left)
  const phase = finished != null ? 'done' : st.kind

  return <div className="narrow wod-page">
    <div className="hdr">
      <button className="iconbtn" data-back="/train/strength" onClick={() => nav('/train/strength')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginInlineStart: 12 }}><h1>{t('Timer')}</h1><div className="sub">EMOM · AMRAP · Tabata · For Time</div></div>
    </div>

    {!run ? <>
      <Segmented options={WOD_MODES.map(m => ({ value: m, label: MODE_LABEL[m] }))} value={cfg.mode} onChange={mode => set({ mode })} />
      <div className="muted small wod-help">{t(HELP[cfg.mode])}</div>
      <div className="card wod-setup">
        {cfg.mode === 'emom' && <>
          <label className="wod-field"><span>{t('Every')}</span><Stepper value={cfg.every} min={10} max={600} step={5} decimal={false} onChange={v => set({ every: v })} unit={t('sec')} ariaLabel={t('Every')} /></label>
          <label className="wod-field"><span>{t('Rounds')}</span><Stepper value={cfg.count} min={1} max={99} decimal={false} onChange={v => set({ count: v })} ariaLabel={t('Rounds')} /></label>
        </>}
        {cfg.mode === 'tabata' && <>
          <label className="wod-field"><span>{t('Work')}</span><Stepper value={cfg.work} min={5} max={600} step={5} decimal={false} onChange={v => set({ work: v })} unit={t('sec')} ariaLabel={t('Work')} /></label>
          <label className="wod-field"><span>{t('Rest')}</span><Stepper value={cfg.rest} min={0} max={600} step={5} decimal={false} onChange={v => set({ rest: v })} unit={t('sec')} ariaLabel={t('Rest')} /></label>
          <label className="wod-field"><span>{t('Rounds')}</span><Stepper value={cfg.rounds} min={1} max={99} decimal={false} onChange={v => set({ rounds: v })} ariaLabel={t('Rounds')} /></label>
        </>}
        {(cfg.mode === 'amrap' || cfg.mode === 'fortime') &&
          <label className="wod-field"><span>{cfg.mode === 'amrap' ? t('Time') : t('Time cap')}</span><Stepper value={Math.round(cfg.cap / 60)} min={1} max={120} decimal={false} onChange={v => set({ cap: v * 60 })} unit={t('min')} ariaLabel={t('Minutes')} /></label>}
        <div className="muted small">{t('Total {0}, with {1} seconds to get ready.', clockText(totalOf(cfg)), 10)}</div>
      </div>
      <Button variant="primary" icon="play" onClick={start}>{t('Start')}</Button>
    </> : <>
      <div className={'wod-clock wod-' + phase} role="timer" aria-live="off">
        <div className="wod-phase">{t(PHASE[phase])}</div>
        <div className="wod-time">{over && cfg.mode !== 'fortime' ? clockText(st.elapsed) : big}</div>
        {total > 1 && st.round > 0 && <div className="wod-round">{t('Round {0} of {1}', st.round, total)}</div>}
        {cfg.mode === 'amrap' && <div className="wod-round">{t('Rounds: {0}', rounds)}</div>}
        {cfg.mode === 'fortime' && finished != null && <div className="wod-round">{t('Your time: {0}', clockText(finished))}</div>}
      </div>
      {cfg.mode === 'amrap' && st.kind === 'work' && <Button className="wod-plus" icon="plus" onClick={() => { setRounds(n => n + 1); vibrate(40) }}>{t('Round done')}</Button>}
      {cfg.mode === 'fortime' && st.kind === 'work' && finished == null && <Button className="wod-plus" icon="flag" onClick={finish}>{t('Finish')}</Button>}
      <div className="wod-ctl">
        {!over && (run.pausedAt
          ? <Button variant="primary" icon="play" onClick={resume}>{t('Resume')}</Button>
          : <Button icon="pause" onClick={pause}>{t('Pause')}</Button>)}
        <Button variant={over ? 'primary' : 'ghost'} icon="reset" onClick={reset}>{over ? t('New timer') : t('Reset')}</Button>
      </div>
    </>}
  </div>
}
