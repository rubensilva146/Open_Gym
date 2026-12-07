import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, getLang, useLang } from '../lib/i18n.js'
import { fmtDate, fmtNum, todayISO, uid, DAYS } from '../lib/format.js'
import {
  MEALS, MEAL_LABEL, MEAL_ICON, SUPP_TIMES, SUPP_TIME_LABEL, WATER_STEPS,
  mealsOn, entryTotals, sumTotals, goalsOf, foodsOf, recentFoods, matchesQuery, withStamped,
  entryFromFood, quickEntry, readEntry, readFood, copyMeal, supplementsOf, suppTaken, withSuppTaken,
  waterOn, withWater, shiftDay, macroKcal, macrosFromSplit, progressOf, averageTotals, readSupp,
} from '../lib/nutrition.js'
import { baseFoods } from '../lib/food-db.js'
import { favsOf, favFromMeal, favEntries, goalsOn, dayAdjustOf, ADJUST_MAX } from '../lib/nutrition-plus.js'
import { remindersOf, agendaOn, hhmm, WATER_EVERY_CHOICES } from '../lib/nutrition-reminders.js'
import { MOBILE, syncReminder } from '../lib/mobile.js'
import { lookupBarcode, searchFoods } from '../lib/open-food-facts.js'
import { networkBuilt } from '../lib/build-caps.js'
import { scanCode, webScanner, MODULE_MISSING } from '../lib/scan.js'
import Icon from '../components/Icon.jsx'
import CameraScan from '../components/CameraScan.jsx'
import CardHead from '../components/CardHead.jsx'
import { Button, NumberField, Row, Segmented, SearchField, SelectRow, Switch, TextField } from '../components/ui.jsx'
import { confirmSheet } from '../sheets.jsx'
import './Nutrition.css'

const update = fn => useStore.getState().update(fn)
const toast = message => useUI.getState().toast(message)
const openSheet = render => useUI.getState().openSheet(render)

const kcalText = v => t('{0} kcal', fmtNum(Math.round(v || 0)))
const gText = v => fmtNum(Math.round((v || 0) * 10) / 10) + ' g'
const amountText = e => (e.quick ? t('Quick add') : fmtNum(e.amount) + ' ' + e.unit)
// The serving names of the built-in foods are English keys ("1 slice"); a food from Open Food Facts
// or your own keeps what it says.
const servingLabel = food => (food.src === 'base' ? t(food.servingName) : food.servingName) || t('1 serving')

function dayLabel(d) {
  const today = todayISO()
  if (d === today) return t('Today')
  if (d === shiftDay(today, -1)) return t('Yesterday')
  return fmtDate(d, true)
}

function Bar({ value, goal, color }) {
  const p = progressOf(value, goal)
  return <div className="nu-bar" aria-hidden="true">
    <i style={{ width: Math.min(100, p * 100) + '%', background: p > 1.05 ? 'var(--orange)' : color }} />
  </div>
}

// ---------- sheets ----------

/** How much of a food, in which meal: the step every food goes through on its way into the diary. */
function AmountSheet({ food, entryId, entry, d, meal: meal0, close }) {
  const editing = !!entryId
  const [amount, setAmount] = useState(() => (entry ? entry.amount : food.lastAmount || food.serving || 100))
  const [meal, setMeal] = useState(entry?.meal || meal0 || 'snacks')
  const totals = entryTotals({ per: food.per, amount: amount || 0 })
  const presets = [...new Set([food.serving, 100, food.lastAmount].filter(v => v > 0))]

  const save = () => {
    if (!(amount > 0)) { toast(t('Enter how much you had')); return }
    const at = entry?.at || Date.now()
    const next = entryFromFood(food, { d: entry?.d || d, meal, amount, foodId: food.foodId || (food.src === 'own' ? food.id : undefined), at })
    update(s => { s.foodLog = withStamped(s.foodLog, entryId || uid(), next) })
    close()
    toast(editing ? t('Saved') : t('Added to {0}', t(MEAL_LABEL[meal]).toLowerCase()))
  }
  const remove = () => {
    update(s => { s.foodLog = withStamped(s.foodLog, entryId, null) })
    close()
    toast(t('Removed'))
  }
  const keep = () => {
    const clean = readFood({ ...food, src: 'own' })
    if (!clean) return
    update(s => { s.foods = withStamped(s.foods, uid(), clean) })
    toast(t('Saved to my foods'))
  }
  const own = useStore(s => s.S.foods)
  const isOwn = food.src === 'own' || foodsOf({ foods: own }).some(f => f.name === food.name && (f.brand || '') === (food.brand || ''))

  return <>
    <h3 style={{ marginBottom: 2 }}>{food.name}</h3>
    {food.brand && <div className="muted small">{food.brand}</div>}
    <div className="muted small" style={{ marginBottom: 14 }}>{t('Per 100 {0}', food.unit)}: {kcalText(food.per.kcal)} · P {gText(food.per.p)} · C {gText(food.per.c)} · F {gText(food.per.f)}</div>

    <label className="nu-field">
      <span>{t('Amount')}</span>
      <span className="measure-input"><NumberField value={amount} onChange={setAmount} aria-label={t('Amount')} /><i>{food.unit}</i></span>
    </label>
    {presets.length > 0 && <div className="chips fit" style={{ margin: '8px 0 4px' }}>
      {presets.map(v => <button key={v} type="button" className={'chip nocap' + (amount === v ? ' on' : '')} onClick={() => setAmount(v)}>
        {v === food.serving ? servingLabel(food) + ' · ' : ''}{fmtNum(v)} {food.unit}</button>)}
      {food.serving > 0 && <button type="button" className="chip nocap" onClick={() => setAmount(Math.round(food.serving * 2 * 10) / 10)}>2 × {servingLabel(food)}</button>}
    </div>}

    <div className="nu-totals">
      <div><b>{fmtNum(Math.round(totals.kcal))}</b><span>kcal</span></div>
      <div><b>{gText(totals.p)}</b><span>{t('Protein')}</span></div>
      <div><b>{gText(totals.c)}</b><span>{t('Carbs')}</span></div>
      <div><b>{gText(totals.f)}</b><span>{t('Fat')}</span></div>
    </div>

    <div className="sect-b" style={{ marginBottom: 14 }}>
      <SelectRow title={t('Meal')} value={meal} onChange={setMeal} sheetTitle={t('Meal')}
        options={MEALS.map(m => ({ value: m, label: t(MEAL_LABEL[m]) }))} />
    </div>
    <Button variant="primary" onClick={save}>{editing ? t('Save') : t('Add')}</Button>
    {!isOwn && <><div style={{ height: 8 }} /><Button icon="plus" onClick={keep}>{t('Save to my foods')}</Button></>}
    {editing && <><div style={{ height: 8 }} /><Button variant="ghost" className="danger" icon="trash" onClick={remove}>{t('Remove')}</Button></>}
  </>
}

export function amountSheet(food, opts) {
  return openSheet(close => <AmountSheet food={food} {...opts} close={close} />)
}

/** A food of your own: name, numbers per 100 g or ml, and a serving if it comes in one. */
function FoodEditor({ id, food, onSaved, close }) {
  const [name, setName] = useState(food?.name || '')
  const [brand, setBrand] = useState(food?.brand || '')
  const [unit, setUnit] = useState(food?.unit || 'g')
  const [per, setPer] = useState(() => ({ kcal: null, p: null, c: null, f: null, fib: null, sug: null, salt: null, ...(food?.per || {}) }))
  const [serving, setServing] = useState(food?.serving ?? null)
  const [servingName, setServingName] = useState(food?.servingName || '')
  const set = k => v => setPer(p => ({ ...p, [k]: v }))
  const fromMacros = macroKcal({ p: per.p || 0, c: per.c || 0, f: per.f || 0 })

  const save = () => {
    if (!name.trim()) { toast(t('Give it a name')); return }
    const clean = readFood({
      name, brand, unit, per: { ...per, kcal: per.kcal ?? fromMacros },
      serving, servingName, code: food?.code, src: 'own',
    })
    const key = id || uid()
    update(s => { s.foods = withStamped(s.foods, key, clean) })
    close()
    toast(t('Saved to my foods'))
    onSaved?.({ id: key, ...clean })
  }
  const remove = () => confirmSheet({
    title: t('Delete this food?'),
    message: t('It goes from your foods. What you already logged stays in the diary.'),
    confirmText: t('Delete'), danger: true,
    onConfirm: () => { update(s => { s.foods = withStamped(s.foods, id, null) }); close() },
  })
  const num = (k, label, decimal = true) => <label className="nu-field" key={k}>
    <span>{label}</span>
    <span className="measure-input"><NumberField nullable decimal={decimal} value={per[k]} onChange={set(k)} aria-label={label} /><i>{k === 'kcal' ? 'kcal' : 'g'}</i></span>
  </label>

  return <>
    <h3>{id ? t('Edit food') : t('New food')}</h3>
    <TextField value={name} onChange={e => setName(e.target.value)} placeholder={t('Name, like “Oat porridge”')} aria-label={t('Name')} maxLength={80} />
    <div style={{ height: 8 }} />
    <TextField value={brand} onChange={e => setBrand(e.target.value)} placeholder={t('Brand (optional)')} aria-label={t('Brand')} maxLength={80} />
    <div style={{ height: 12 }} />
    <Segmented value={unit} onChange={setUnit} options={[{ value: 'g', label: t('Per 100 g') }, { value: 'ml', label: t('Per 100 ml') }]} />
    <div className="nu-form">
      {num('kcal', t('Calories'), false)}
      {num('p', t('Protein'))}
      {num('c', t('Carbs'))}
      {num('f', t('Fat'))}
      {num('fib', t('Fibre'))}
      {num('sug', t('of which sugars'))}
      {num('salt', t('Salt'))}
    </div>
    {per.kcal == null && fromMacros > 0 && <div className="muted small" style={{ marginTop: 6 }}>{t('Left empty, calories come from the macros: {0}.', kcalText(fromMacros))}</div>}
    <h4 className="sec" style={{ marginTop: 16 }}>{t('Serving (optional)')}</h4>
    <div className="nu-form">
      <label className="nu-field">
        <span>{t('One serving')}</span>
        <span className="measure-input"><NumberField nullable value={serving} onChange={setServing} aria-label={t('One serving')} /><i>{unit}</i></span>
      </label>
    </div>
    <TextField value={servingName} onChange={e => setServingName(e.target.value)} placeholder={t('Called, like “1 scoop” or “1 slice”')} aria-label={t('Serving name')} maxLength={40} />
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
    {id && <><div style={{ height: 8 }} /><Button variant="ghost" className="danger" icon="trash" onClick={remove}>{t('Delete')}</Button></>}
  </>
}

export function foodEditorSheet(id = null, food = null, onSaved) {
  return openSheet(close => <FoodEditor id={id} food={food} onSaved={onSaved} close={close} />)
}

function QuickAdd({ d, meal: meal0, entryId, entry, close }) {
  const [name, setName] = useState(entry?.name || '')
  const [v, setV] = useState(() => ({ kcal: entry?.per.kcal ?? null, p: entry?.per.p ?? null, c: entry?.per.c ?? null, f: entry?.per.f ?? null }))
  const [meal, setMeal] = useState(entry?.meal || meal0)
  const set = k => x => setV(o => ({ ...o, [k]: x }))
  const fromMacros = macroKcal({ p: v.p || 0, c: v.c || 0, f: v.f || 0 })
  const save = () => {
    const kcal = v.kcal ?? fromMacros
    if (!(kcal > 0)) { toast(t('Enter the calories, or the macros')); return }
    const next = quickEntry({ d: entry?.d || d, meal, name: name || t('Quick add'), kcal, p: v.p || 0, c: v.c || 0, f: v.f || 0, at: entry?.at || Date.now() })
    update(s => { s.foodLog = withStamped(s.foodLog, entryId || uid(), next) })
    close()
    toast(t('Saved'))
  }
  const remove = () => { update(s => { s.foodLog = withStamped(s.foodLog, entryId, null) }); close(); toast(t('Removed')) }
  return <>
    <h3>{t('Quick add')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>{t('Just the numbers, for a meal out or anything you would rather not weigh.')}</div>
    <TextField value={name} onChange={e => setName(e.target.value)} placeholder={t('What was it? (optional)')} aria-label={t('Name')} maxLength={80} />
    <div className="nu-form">
      {[['kcal', t('Calories'), 'kcal'], ['p', t('Protein'), 'g'], ['c', t('Carbs'), 'g'], ['f', t('Fat'), 'g']].map(([k, label, u]) =>
        <label className="nu-field" key={k}><span>{label}</span>
          <span className="measure-input"><NumberField nullable decimal={k !== 'kcal'} value={v[k]} onChange={set(k)} aria-label={label} /><i>{u}</i></span>
        </label>)}
    </div>
    {v.kcal == null && fromMacros > 0 && <div className="muted small" style={{ marginTop: 6 }}>{t('Left empty, calories come from the macros: {0}.', kcalText(fromMacros))}</div>}
    <div className="sect-b" style={{ margin: '12px 0 14px' }}>
      <SelectRow title={t('Meal')} value={meal} onChange={setMeal} sheetTitle={t('Meal')} options={MEALS.map(m => ({ value: m, label: t(MEAL_LABEL[m]) }))} />
    </div>
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
    {entryId && <><div style={{ height: 8 }} /><Button variant="ghost" className="danger" icon="trash" onClick={remove}>{t('Remove')}</Button></>}
  </>
}

const quickAddSheet = opts => openSheet(close => <QuickAdd {...opts} close={close} />)

/** Scans a barcode and looks it up: the food when Open Food Facts knows it, else a new food to fill in. */
async function scanFood({ d, meal }) {
  const found = async code => {
    if (!code?.value) return
    toast(t('Looking it up…'))
    try {
      const food = await lookupBarcode(code.value, { lang: getLang() })
      if (food) amountSheet(food, { d, meal })
      else { toast(t('Not found. Add it as your own food.')); foodEditorSheet(null, { code: code.value }, f => amountSheet(f, { d, meal })) }
    } catch { toast(t('Could not reach Open Food Facts. Check your connection.')) }
  }
  const camera = () => openSheet(closeCam => <CameraScan onCancel={closeCam} onFound={code => { closeCam(); found(code) }} importPhoto
    onImportError={msg => toast(msg)} />)
  if (await webScanner()) { camera(); return }
  try {
    const code = await scanCode()
    if (code) found(code)
  } catch (e) {
    if (e && e.message === MODULE_MISSING) { camera(); return }
    const m = String(e && e.message)
    toast(m === 'permission-denied' ? t('Camera permission is needed to scan. Enable it in Settings.')
      : m === 'unsupported' ? t('Scanning is not available on this device.') : t('Could not start the scanner'))
  }
}

/** Search your foods, the ones you had lately, the built-in list and Open Food Facts. */
function AddFood({ d, meal, close }) {
  useLang()
  const S = useStore(s => s.S)
  const [q, setQ] = useState('')
  const [online, setOnline] = useState({ q: '', busy: false, list: null, error: false })
  const ctl = useRef(null)
  useEffect(() => () => ctl.current?.abort(), [])
  const lang = getLang()
  const own = useMemo(() => foodsOf(S), [S.foods])
  const recent = useMemo(() => recentFoods(S, 15), [S.foodLog])
  const favs = useMemo(() => favsOf(S), [S.mealFavs])
  const base = useMemo(() => baseFoods(lang), [lang])

  const pick = food => { close(); amountSheet(food, { d, meal }) }
  const query = q.trim()
  const ownHits = own.filter(f => matchesQuery(f, query))
  const recentHits = recent.filter(f => matchesQuery(f, query) && !own.some(o => o.name === f.name && (o.brand || '') === (f.brand || '')))
  const baseHits = query ? base.filter(f => matchesQuery(f, query)) : []
  const favHits = favs.filter(f => matchesQuery({ name: f.name }, query))
  const logFav = fav => {
    update(s => { for (const [id, e] of favEntries(fav, { d, meal, newId: uid })) s.foodLog = withStamped(s.foodLog, id, e) })
    close()
    toast(t('{0} added', fav.name))
  }

  const goOnline = async () => {
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    setOnline({ q: query, busy: true, list: null, error: false })
    try {
      const list = await searchFoods(query, { lang, signal: c.signal })
      if (!c.signal.aborted) setOnline({ q: query, busy: false, list, error: false })
    } catch {
      if (!c.signal.aborted) setOnline({ q: query, busy: false, list: null, error: true })
    }
  }

  const foodRow = (f, key, sub) => <Row key={key} title={f.name}
    subtitle={[f.brand, sub, kcalText(f.per.kcal) + ' / 100 ' + f.unit].filter(Boolean).join(' · ')}
    accessory="chevron" onClick={() => pick(f)} />

  return <>
    <h3>{t('Add to {0}', t(MEAL_LABEL[meal]).toLowerCase())}</h3>
    <SearchField value={q} onChange={e => setQ(e.target.value)} onClear={() => setQ('')} placeholder={t('Search foods')} aria-label={t('Search foods')} autoFocus />
    <div className="nu-actions">
      <Button size="sm" icon="qr" onClick={() => { close(); scanFood({ d, meal }) }}>{t('Scan barcode')}</Button>
      <Button size="sm" icon="bolt" onClick={() => { close(); quickAddSheet({ d, meal }) }}>{t('Quick add')}</Button>
      <Button size="sm" icon="plus" onClick={() => { close(); foodEditorSheet(null, query ? { name: query } : null, f => amountSheet(f, { d, meal })) }}>{t('New food')}</Button>
    </div>

    {favHits.length > 0 && <><h4 className="sec">{t('Favourite meals')}</h4>
      <div className="sect-b">{favHits.map(f => <Row key={'fav' + f.id} icon="star" title={f.name}
        subtitle={kcalText(f.totals.kcal) + ' · ' + f.items.map(i => i.name).join(', ')} accessory="chevron" onClick={() => logFav(f)} />)}</div></>}
    {recentHits.length > 0 && <><h4 className="sec">{t('Recent')}</h4>
      <div className="sect-b">{recentHits.map(f => foodRow(f, 'r' + f.key, t('last time {0}', fmtNum(f.lastAmount) + ' ' + f.unit)))}</div></>}
    {ownHits.length > 0 && <><h4 className="sec">{t('My foods')}</h4>
      <div className="sect-b">{ownHits.map(f => foodRow(f, 'o' + f.id))}</div></>}
    {baseHits.length > 0 && <><h4 className="sec">{t('Common foods')}</h4>
      <div className="sect-b">{baseHits.slice(0, 40).map(f => foodRow(f, f.id))}</div></>}

    {!query && !recentHits.length && !ownHits.length && !favHits.length && <div className="empty small">{t('Type a food to search, or scan the barcode on the packet.')}</div>}
    {query && !ownHits.length && !recentHits.length && !baseHits.length && !favHits.length && <div className="empty small">{t('Nothing here by that name yet.')}</div>}

    {query.length >= 2 && networkBuilt() && <>
      <h4 className="sec">{t('Open Food Facts')}</h4>
      {online.q !== query || (!online.busy && !online.list && !online.error)
        ? <Button icon="globe" onClick={goOnline}>{t('Search “{0}” online', query)}</Button>
        : online.busy ? <div className="empty small">{t('Searching…')}</div>
          : online.error ? <><div className="empty small">{t('Could not reach Open Food Facts. Check your connection.')}</div><Button onClick={goOnline}>{t('Try again')}</Button></>
            : online.list.length ? <div className="sect-b">{online.list.map((f, i) => foodRow(f, 'off' + i))}</div>
              : <div className="empty small">{t('Nothing found online either.')}</div>}
      <div className="muted small" style={{ marginTop: 6 }}>{t('Product data from Open Food Facts, made by volunteers. Check it against the packet.')}</div>
    </>}
  </>
}

export function addFoodSheet(d, meal) {
  return openSheet(close => <AddFood d={d} meal={meal} close={close} />)
}

function MyFoods({ close }) {
  const S = useStore(s => s.S)
  const own = foodsOf(S)
  const favs = favsOf(S)
  const dropFav = f => confirmSheet({
    title: t('Remove {0}?', f.name), message: t('The meals you already logged stay in your diary.'), confirmText: t('Remove'), danger: true,
    onConfirm: () => update(s => { s.mealFavs = withStamped(s.mealFavs, f.id, null) }),
  })
  return <>
    <h3>{t('My foods')}</h3>
    <Button icon="plus" onClick={() => foodEditorSheet()}>{t('New food')}</Button>
    <div style={{ height: 12 }} />
    {own.length ? <div className="sect-b">{own.map(f => <Row key={f.id} title={f.name}
      subtitle={[f.brand, kcalText(f.per.kcal) + ' / 100 ' + f.unit].filter(Boolean).join(' · ')}
      accessory="chevron" onClick={() => foodEditorSheet(f.id, f)} />)}</div>
      : <div className="empty small">{t('Foods you make or save show up here, ready to log again.')}</div>}
    <h4 className="sec">{t('Favourite meals')}</h4>
    {favs.length ? <div className="sect-b">{favs.map(f => <Row key={f.id} icon="star" title={f.name}
      subtitle={f.items.map(i => i.name).join(', ')} value={kcalText(f.totals.kcal)} onClick={() => dropFav(f)} />)}</div>
      : <div className="empty small">{t('Save a meal as a favourite from its card, then log it again in one tap.')}</div>}
    <div style={{ height: 12 }} />
    <Button variant="ghost" onClick={close}>{t('Done')}</Button>
  </>
}

function Goals({ close }) {
  const S = useStore(s => s.S)
  const g = goalsOf(S)
  const [v, setV] = useState(g)
  const [adj, setAdj] = useState(dayAdjustOf(S))
  const set = k => x => setV(o => ({ ...o, [k]: x }))
  const setA = k => x => setAdj(o => ({ ...o, [k]: x }))
  const split = () => setV(o => ({ ...o, ...macrosFromSplit(o.kcal, { p: 30, c: 40, f: 30 }) }))
  const fromMacros = macroKcal(v)
  const save = () => {
    update(s => {
      s.nutritionGoals = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.max(0, Math.round(Number(x) || 0))]))
      s.nutritionDayAdjust = Object.fromEntries(Object.entries(adj).map(([k, x]) => [k, Math.min(ADJUST_MAX, Math.max(0, Math.round(Number(x) || 0)))]))
    })
    close()
    toast(t('Goals saved'))
  }
  return <>
    <h3>{t('Daily goals')}</h3>
    <div className="nu-form">
      {[['kcal', t('Calories'), 'kcal'], ['p', t('Protein'), 'g'], ['c', t('Carbs'), 'g'], ['f', t('Fat'), 'g'], ['water', t('Water'), 'ml']].map(([k, label, u]) =>
        <label className="nu-field" key={k}><span>{label}</span>
          <span className="measure-input"><NumberField decimal={false} value={v[k]} onChange={set(k)} aria-label={label} /><i>{u}</i></span>
        </label>)}
    </div>
    <div className="muted small" style={{ marginTop: 6 }}>{t('Your macros add up to {0}.', kcalText(fromMacros))}</div>
    <div style={{ height: 8 }} />
    <Button size="sm" variant="ghost" icon="calculator" onClick={split}>{t('Macros from calories (30% protein, 40% carbs, 30% fat)')}</Button>
    <div className="muted small" style={{ marginTop: 6 }}>{t('A common start for training: about 1.6 to 2.2 g of protein per kg of body weight.')}</div>
    <h4 className="sec">{t('Training and rest days')}</h4>
    <div className="nu-form">
      {[['train', t('More on training days')], ['rest', t('Less on rest days')]].map(([k, label]) =>
        <label className="nu-field" key={k}><span>{label}</span>
          <span className="measure-input"><NumberField decimal={false} value={adj[k]} onChange={setA(k)} aria-label={label} /><i>kcal</i></span>
        </label>)}
    </div>
    <div className="muted small" style={{ marginTop: 6 }}>{t('A day with a workout logged or planned counts as training. The difference goes to carbs. 0 leaves the day as it is.')}</div>
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
  </>
}

const goalsSheet = () => openSheet(close => <Goals close={close} />)

function SuppEditor({ id, supp, close }) {
  const [name, setName] = useState(supp?.name || '')
  const [dose, setDose] = useState(supp?.dose || '')
  const [when, setWhen] = useState(supp?.when || 'morning')
  const [time, setTime] = useState(supp?.time || '')
  const [days, setDays] = useState(() => new Set(supp?.days?.length ? supp.days : [0, 1, 2, 3, 4, 5, 6]))
  const flipDay = d => setDays(old => { const n = new Set(old); if (n.has(d)) { if (n.size > 1) n.delete(d) } else n.add(d); return n })
  const save = () => {
    if (!name.trim()) { toast(t('Give it a name')); return }
    const clean = readSupp({ name, dose, when, time: time || undefined, days: days.size < 7 ? [...days] : undefined, order: supp?.order ?? Date.now() })
    update(s => { s.supplements = withStamped(s.supplements, id || uid(), clean) })
    close()
    if (time && !remindersOf(useStore.getState().S).supps.on) toast(t('Turn on supplement reminders to get an alert at {0}.', time))
  }
  const remove = () => confirmSheet({
    title: t('Delete this supplement?'), message: t('The days you ticked it off are kept.'), confirmText: t('Delete'), danger: true,
    onConfirm: () => { update(s => { s.supplements = withStamped(s.supplements, id, null) }); close() },
  })
  return <>
    <h3>{id ? t('Edit supplement') : t('New supplement')}</h3>
    <TextField value={name} onChange={e => setName(e.target.value)} placeholder={t('Name, like “Creatine”')} aria-label={t('Name')} maxLength={60} />
    <div style={{ height: 8 }} />
    <TextField value={dose} onChange={e => setDose(e.target.value)} placeholder={t('Dose, like “5 g” or “2 capsules” (optional)')} aria-label={t('Dose')} maxLength={40} />
    <div className="sect-b" style={{ margin: '12px 0 14px' }}>
      <SelectRow title={t('When')} value={when} onChange={setWhen} sheetTitle={t('When')} options={SUPP_TIMES.map(w => ({ value: w, label: t(SUPP_TIME_LABEL[w]) }))} />
      <Row icon="bell" iconTint="var(--orange)" title={t('Reminder at')} subtitle={time ? null : t('No reminder')}>
        <input type="time" className="timef" value={time} aria-label={t('Reminder at')} onChange={e => setTime(e.target.value)} />
      </Row>
    </div>
    <h4 className="sec">{t('On these days')}</h4>
    <div className="chips fit" style={{ marginBottom: 14 }}>
      {[1, 2, 3, 4, 5, 6, 0].map(d => <button key={d} type="button" aria-pressed={days.has(d)} className={'chip nocap' + (days.has(d) ? ' on' : '')} onClick={() => flipDay(d)}>{t(DAYS[d])}</button>)}
    </div>
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
    {time && <><div style={{ height: 8 }} /><Button variant="ghost" onClick={() => setTime('')}>{t('No reminder')}</Button></>}
    {id && <><div style={{ height: 8 }} /><Button variant="ghost" className="danger" icon="trash" onClick={remove}>{t('Delete')}</Button></>}
  </>
}

const suppEditorSheet = (id, supp) => openSheet(close => <SuppEditor id={id} supp={supp} close={close} />)

const SUPP_IDEAS = ['Creatine', 'Whey protein', 'Vitamin D', 'Omega 3', 'Magnesium', 'Multivitamin', 'Caffeine', 'Zinc']

function Supplements({ close }) {
  const S = useStore(s => s.S)
  const list = supplementsOf(S)
  const quick = name => update(s => { s.supplements = withStamped(s.supplements, uid(), readSupp({ name: t(name), when: name === 'Caffeine' ? 'pre' : name === 'Creatine' || name === 'Whey protein' ? 'post' : name === 'Magnesium' ? 'evening' : 'morning', order: Date.now() })) })
  const ideas = SUPP_IDEAS.filter(n => !list.some(s => s.name.toLowerCase() === t(n).toLowerCase()))
  return <>
    <h3>{t('My supplements')}</h3>
    {list.length ? <div className="sect-b">{list.map(s => <Row key={s.id} icon="pill" iconTint="var(--purple)" title={s.name}
      subtitle={[s.dose, s.time || t(SUPP_TIME_LABEL[s.when]), s.days ? s.days.map(d => t(DAYS[d])).join(' ') : null].filter(Boolean).join(' · ')} accessory="chevron" onClick={() => suppEditorSheet(s.id, s)} />)}</div>
      : <div className="empty small">{t('Add what you take, then tick it off each day.')}</div>}
    <div style={{ height: 10 }} />
    <Button icon="plus" onClick={() => suppEditorSheet()}>{t('New supplement')}</Button>
    {ideas.length > 0 && <>
      <h4 className="sec" style={{ marginTop: 16 }}>{t('Add in one tap')}</h4>
      <div className="chips fit">{ideas.map(n => <button key={n} type="button" className="chip nocap" onClick={() => quick(n)}>+ {t(n)}</button>)}</div>
    </>}
    <div style={{ height: 14 }} />
    <Button variant="ghost" onClick={close}>{t('Done')}</Button>
  </>
}

const supplementsSheet = () => openSheet(close => <Supplements close={close} />)

function Reminders({ close }) {
  const S = useStore(s => s.S)
  const r = remindersOf(S)
  const save = patch => {
    update(s => {
      const cur = remindersOf(s)
      s.nutritionReminders = { water: { ...cur.water, ...(patch.water || {}) }, supps: { ...cur.supps, ...(patch.supps || {}) } }
    })
    // On the phone the alerts are queued at once, asking for permission the first time.
    const turnedOn = patch.water?.on === true || patch.supps?.on === true
    if (MOBILE) syncReminder({ ...useStore.getState().S }, turnedOn).then(ok => { if (turnedOn && ok === false) toast(t('Allow notifications for openGym in your phone’s settings.')) }).catch(() => {})
  }
  const everyLabel = m => (m % 60 ? t('Every {0} min', m) : m === 60 ? t('Every hour') : t('Every {0} hours', m / 60))
  const timed = supplementsOf(S).filter(s => s.time)
  return <>
    <h3>{t('Reminders')}</h3>
    <div className="sect-b" style={{ marginBottom: 14 }}>
      <Row icon="drop" iconTint="var(--blue)" title={t('Water reminders')} subtitle={t('Stop for the day once you reach your goal.')}>
        <Switch checked={r.water.on} onChange={on => save({ water: { on } })} aria-label={t('Water reminders')} />
      </Row>
      {r.water.on && <>
        <Row icon="sunrise" iconTint="var(--orange)" title={t('From')}>
          <input type="time" className="timef" value={r.water.from} aria-label={t('From')} onChange={e => e.target.value && save({ water: { from: e.target.value } })} />
        </Row>
        <Row icon="moon" iconTint="var(--indigo)" title={t('Until')}>
          <input type="time" className="timef" value={r.water.to} aria-label={t('Until')} onChange={e => e.target.value && save({ water: { to: e.target.value } })} />
        </Row>
        <SelectRow title={t('How often')} sheetTitle={t('How often')} value={r.water.every} onChange={v => save({ water: { every: Number(v) } })}
          options={WATER_EVERY_CHOICES.map(m => ({ value: m, label: everyLabel(m) }))} />
      </>}
    </div>
    <div className="sect-b" style={{ marginBottom: 8 }}>
      <Row icon="pill" iconTint="var(--purple)" title={t('Supplement reminders')} subtitle={t('At the time set on each supplement, on its days, until you tick it off.')}>
        <Switch checked={r.supps.on} onChange={on => save({ supps: { on } })} aria-label={t('Supplement reminders')} />
      </Row>
    </div>
    {r.supps.on && !timed.length && <div className="muted small" style={{ margin: '0 4px 10px' }}>{t('None of your supplements has a time yet. Open one and set “Reminder at”.')}</div>}
    <div className="muted small" style={{ margin: '4px 4px 14px', lineHeight: 1.45 }}>
      {MOBILE ? t('Comes from this phone, even offline.') : t('Alerts ring only in the phone app. Here you still see the day’s agenda.')}
    </div>
    <Button variant="ghost" onClick={close}>{t('Done')}</Button>
  </>
}

const remindersSheet = () => openSheet(close => <Reminders close={close} />)

function AgendaCard({ S, d }) {
  const items = agendaOn(S, d)
  const r = remindersOf(S)
  const toggleSupp = id => update(s => { s.suppLog = withSuppTaken(s.suppLog, d, id, !suppTaken(s, d, id)) })
  const now = new Date()
  const nowMin = d === todayISO() ? now.getHours() * 60 + now.getMinutes() : -1
  return <div className="card">
    <CardHead icon="clock" tint="var(--indigo)" title={t('Agenda')}
      sub={r.water.on || r.supps.on ? t('Reminders on') : t('Reminders off')}
      action={<Button size="sm" variant="ghost" icon="bell" onClick={remindersSheet}>{t('Reminders')}</Button>} />
    {items.length ? <div className="nu-agenda">{items.map((it, i) => {
      const late = !it.done && it.at != null && nowMin >= 0 && it.at < nowMin
      return <button key={i} type="button" className={'nu-ag' + (it.done ? ' done' : '') + (late ? ' late' : '')}
        onClick={() => (it.kind === 'supp' ? toggleSupp(it.id) : update(s => { s.water = withWater(s.water, d, waterOn(s, d) + WATER_STEPS[0]) }))}
        aria-label={it.kind === 'supp' ? it.name : t('Water') + ' +' + WATER_STEPS[0] + ' ml'}>
        <span className="nu-ag-t">{it.at == null ? '–' : hhmm(it.at)}</span>
        <Icon name={it.kind === 'water' ? 'drop' : 'pill'} />
        <span className="grow">{it.kind === 'water' ? t('A glass of water') : it.name + (it.dose ? ' · ' + it.dose : '')}</span>
        <Icon name={it.done ? 'checkCircle' : it.kind === 'water' ? 'plus' : 'dot'} />
      </button>
    })}</div> : <div className="muted small">{t('Set a time on your supplements, or turn on water reminders, and your day’s plan shows here.')}</div>}
  </div>
}

// ---------- the page ----------

function FavName({ S, d, meal, close }) {
  const [name, setName] = useState(t(MEAL_LABEL[meal]) + ' ' + fmtDate(d, true))
  const save = () => {
    const fav = favFromMeal(S, d, meal, name)
    if (!fav) return
    update(s => { s.mealFavs = withStamped(s.mealFavs, uid(), fav) })
    close()
    toast(t('Saved to favourite meals'))
  }
  return <>
    <h3>{t('Save as favourite')}</h3>
    <TextField value={name} onChange={e => setName(e.target.value)} aria-label={t('Name')} maxLength={40} autoFocus />
    <div className="muted small" style={{ marginTop: 6 }}>{t('Log it again in one tap from Add, in any meal.')}</div>
    <div style={{ height: 14 }} />
    <Button variant="primary" disabled={!name.trim()} onClick={save}>{t('Save')}</Button>
  </>
}
const favSheet = (S, d, meal) => openSheet(close => <FavName S={S} d={d} meal={meal} close={close} />)

function MealCard({ S, d, meal, entries }) {
  const total = sumTotals(entries.map(entryTotals))
  const yesterday = shiftDay(d, -1)
  const canCopy = !entries.length && mealsOn(S, yesterday)[meal].length > 0
  const copy = () => {
    const pairs = copyMeal(S, yesterday, d, meal, uid)
    update(s => { for (const [id, e] of pairs) s.foodLog = withStamped(s.foodLog, id, e) })
    toast(t('Copied from yesterday'))
  }
  const edit = e => {
    const entry = readEntry(e)
    if (entry.quick) quickAddSheet({ d, meal, entryId: e.id, entry })
    else amountSheet({ name: entry.name, brand: entry.brand, unit: entry.unit, per: entry.per, serving: entry.serving, servingName: entry.servingName, foodId: entry.foodId, src: entry.foodId ? 'own' : 'diary' },
      { entryId: e.id, entry, d, meal })
  }
  return <div className="card nu-meal">
    <CardHead icon={MEAL_ICON[meal]} tint="var(--orange)" title={t(MEAL_LABEL[meal])}
      sub={entries.length ? kcalText(total.kcal) + ' · P ' + fmtNum(Math.round(total.p)) + ' · C ' + fmtNum(Math.round(total.c)) + ' · F ' + fmtNum(Math.round(total.f)) : null}
      action={<Button size="sm" icon="plus" onClick={() => addFoodSheet(d, meal)} aria-label={t('Add to {0}', t(MEAL_LABEL[meal]).toLowerCase())}>{t('Add')}</Button>} />
    {entries.length > 0 && <div className="sect-b">{entries.map(e => <Row key={e.id} title={e.name}
      subtitle={[e.brand, amountText(e)].filter(Boolean).join(' · ')} value={fmtNum(Math.round(entryTotals(e).kcal))} onClick={() => edit(e)} />)}</div>}
    {canCopy && <Button size="sm" variant="ghost" icon="copy" onClick={copy}>{t('Same as yesterday')}</Button>}
    {entries.length > 0 && <Button size="sm" variant="ghost" icon="star" onClick={() => favSheet(S, d, meal)}>{t('Save as favourite')}</Button>}
  </div>
}

export function Nutrition() {
  useLang()
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const [params, setParams] = useSearchParams()
  const today = todayISO()
  const d = /^\d{4}-\d{2}-\d{2}$/.test(params.get('d') || '') && params.get('d') <= today ? params.get('d') : today
  const go = n => { const next = shiftDay(d, n); setParams(next === today ? {} : { d: next }, { replace: true }) }

  const goals = goalsOn(S, d)
  const meals = mealsOn(S, d)
  const total = sumTotals(MEALS.flatMap(m => meals[m]).map(entryTotals))
  const left = goals.kcal - total.kcal
  const water = waterOn(S, d)
  const supps = supplementsOf(S)
  const week = averageTotals(S, shiftDay(today, -6), today)

  const addWater = ml => update(s => { s.water = withWater(s.water, d, waterOn(s, d) + ml) })
  const toggleSupp = id => update(s => { s.suppLog = withSuppTaken(s.suppLog, d, id, !suppTaken(s, d, id)) })

  return <div className="narrow nu-page">
    <div className="hdr">
      <button className="iconbtn" data-back="/home" onClick={() => nav('/home')} aria-label={t('Home')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginInlineStart: 12 }}><h1>{t('Nutrition')}</h1><div className="sub">{t('Food, supplements and water')}</div></div>
      <button className="iconbtn" onClick={() => openSheet(close => <MyFoods close={close} />)} aria-label={t('My foods')} title={t('My foods')}><Icon name="list" /></button>
      <button className="iconbtn" onClick={goalsSheet} aria-label={t('Daily goals')} title={t('Daily goals')}><Icon name="target" /></button>
    </div>

    <div className="nu-day">
      <button className="iconbtn" onClick={() => go(-1)} aria-label={t('Previous day')}><Icon name="chevronLeft" /></button>
      <b>{dayLabel(d)}</b>
      <button className="iconbtn" onClick={() => go(1)} disabled={d >= today} aria-label={t('Next day')}><Icon name="chevronRight" /></button>
    </div>

    <div className="card nu-summary">
      <div className="nu-kcal">
        <div><b>{fmtNum(goals.kcal)}</b><span>{t('Goal')}</span></div>
        <i>−</i>
        <div><b>{fmtNum(total.kcal)}</b><span>{t('Food')}</span></div>
        <i>=</i>
        <div className={left < 0 ? 'over' : ''}><b>{fmtNum(Math.abs(left))}</b><span>{left < 0 ? t('Over') : t('Remaining')}</span></div>
      </div>
      <Bar value={total.kcal} goal={goals.kcal} color="var(--green)" />
      {goals.day && goals.delta !== 0 && <div className="muted small nu-dayadj">
        <Icon name={goals.day === 'train' ? 'dumbbell' : 'moon'} />
        {goals.day === 'train' ? t('Training day: {0}', '+' + kcalText(goals.delta)) : t('Rest day: {0}', '−' + kcalText(-goals.delta))}
      </div>}
      <div className="nu-macros">
        {[['p', t('Protein'), 'var(--blue)'], ['c', t('Carbs'), 'var(--yellow)'], ['f', t('Fat'), 'var(--purple)']].map(([k, label, color]) =>
          <div key={k}>
            <div className="row between small"><span>{label}</span><span className="muted">{fmtNum(Math.round(total[k]))} / {fmtNum(goals[k])} g</span></div>
            <Bar value={total[k]} goal={goals[k]} color={color} />
          </div>)}
      </div>
      {week.days > 1 && <div className="muted small" style={{ marginTop: 10 }}>{t('Last 7 days: {0} a day on average, {1} protein.', kcalText(week.kcal), gText(week.p))}</div>}
    </div>

    {MEALS.map(m => <MealCard key={m} S={S} d={d} meal={m} entries={meals[m]} />)}

    <AgendaCard S={S} d={d} />

    <div className="card">
      <CardHead icon="drop" tint="var(--blue)" title={t('Water')} sub={fmtNum(water) + ' / ' + fmtNum(goals.water) + ' ml'}
        action={water > 0 ? <Button size="sm" variant="ghost" icon="minus" onClick={() => addWater(-WATER_STEPS[0])} aria-label={t('Less water')} /> : null} />
      <Bar value={water} goal={goals.water} color="var(--blue)" />
      <div className="nu-actions">
        {WATER_STEPS.map(ml => <Button key={ml} size="sm" icon="plus" onClick={() => addWater(ml)}>{fmtNum(ml)} ml</Button>)}
      </div>
    </div>

    <div className="card">
      <CardHead icon="pill" tint="var(--purple)" title={t('Supplements')}
        sub={supps.length ? t('{0} of {1} taken', supps.filter(s => suppTaken(S, d, s.id)).length, supps.length) : null}
        action={<Button size="sm" variant="ghost" icon="pencil" onClick={supplementsSheet}>{supps.length ? t('Edit') : t('Add')}</Button>} />
      {supps.length ? <div className="sect-b">{supps.map(s => {
        const on = suppTaken(S, d, s.id)
        return <button key={s.id} type="button" className={'nu-supp' + (on ? ' on' : '')} onClick={() => toggleSupp(s.id)} aria-pressed={on}>
          <span className="nu-check"><Icon name={on ? 'checkCircle' : 'dot'} /></span>
          <span className="grow"><span className="tt">{s.name}</span><span className="ss">{[s.dose, t(SUPP_TIME_LABEL[s.when])].filter(Boolean).join(' · ')}</span></span>
        </button>
      })}</div> : <div className="muted small">{t('Add what you take, then tick it off each day.')}</div>}
    </div>
  </div>
}

export default Nutrition
