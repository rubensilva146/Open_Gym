import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, getLang, useLang } from '../lib/i18n.js'
import { fmtDate, fmtNum, todayISO, uid, DAYS, isoOf } from '../lib/format.js'
import {
  MEALS, MEAL_LABEL, MEAL_ICON, SUPP_TIMES, SUPP_TIME_LABEL, DEFAULT_GOALS, waterStepsOf, WATER_STEP_MIN, WATER_STEP_MAX, mealTabsOf, mealsShown,
  WATER_GOAL_MIN, WATER_GOAL_MAX, WATER_GOAL_CHOICES,
  mealsOn, entryTotals, sumTotals, goalsOf, foodsOf, recentFoods, matchesQuery, withStamped,
  entryFromFood, quickEntry, readEntry, readFood, copyMeal, supplementsOf, suppTaken, withSuppTaken,
  waterOn, withWater, shiftDay, macroKcal, macrosFromSplit, progressOf, averageTotals, readSupp, leanMaint,
} from '../lib/nutrition.js'
import { baseFoods } from '../lib/food-db.js'
import { favsOf, favFromMeal, favEntries, goalsOn, dayAdjustOf, ADJUST_MAX } from '../lib/nutrition-plus.js'
import { remindersOf, agendaOn, hhmm, WATER_EVERY_CHOICES, anyNutritionOn } from '../lib/nutrition-reminders.js'
import { MODES, MODE_LABEL, MAINT_PER_KG, goalsForMode, weightKg, modeOf, suppStock, recipeFood, recipeTotals, weekPlan, shoppingList, plannedCount, plannedFav, planKey, PLAN_DAYS } from '../lib/nutrition-more.js'
import { leanKgOf, scaleCompOf } from '../lib/scale.js'
import { MOBILE, syncReminder } from '../lib/mobile.js'
import { lookupBarcode, searchFoods } from '../lib/open-food-facts.js'
import { networkBuilt } from '../lib/build-caps.js'
import { scanCode, webScanner, MODULE_MISSING } from '../lib/scan.js'
import Icon from '../components/Icon.jsx'
import CameraScan from '../components/CameraScan.jsx'
import CardHead from '../components/CardHead.jsx'
import { Button, NumberField, Row, Segmented, SearchField, SelectRow, Stepper, Switch, TextField } from '../components/ui.jsx'
import { confirmSheet } from '../sheets.jsx'
import { useVitalsDay } from '../components/useVitalsDay.js'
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

/** A recipe: ingredients from your foods, the common foods or what you logged, and how many servings it makes. */
function RecipeEditor({ id, food, close }) {
  useLang()
  const S = useStore(s => s.S)
  const [name, setName] = useState(food?.name || '')
  const [servings, setServings] = useState(food?.recipe?.servings || 1)
  const [items, setItems] = useState(() => food?.recipe?.items || [])
  const [q, setQ] = useState('')
  const lang = getLang()
  const pool = useMemo(() => {
    const seen = new Set(), out = []
    for (const f of [...foodsOf(S).filter(f => f.id !== id), ...recentFoods(S, 30), ...baseFoods(lang)]) {
      const k = (f.name + '|' + (f.brand || '')).toLowerCase()
      if (!seen.has(k)) { seen.add(k); out.push(f) }
    }
    return out
  }, [S.foods, S.foodLog, lang, id])
  const hits = q.trim() ? pool.filter(f => matchesQuery(f, q)).slice(0, 8) : []
  const add = f => { setItems(l => [...l, { name: f.name, unit: f.unit || 'g', amount: f.serving || 100, per: f.per }]); setQ('') }
  const setAmount = i => v => setItems(l => l.map((x, j) => (j === i ? { ...x, amount: v } : x)))
  const drop = i => setItems(l => l.filter((_, j) => j !== i))
  const tot = recipeTotals(items)
  const per = Math.max(1, Math.round(Number(servings) || 1))
  const save = () => {
    const f = recipeFood({ name, servings: per, items })
    if (!f) { toast(name.trim() ? t('Add at least one ingredient') : t('Give it a name')); return }
    update(s => { s.foods = withStamped(s.foods, id || uid(), f) })
    close()
    toast(t('Saved to my foods'))
  }
  const remove = () => confirmSheet({
    title: t('Delete this recipe?'), message: t('It goes from your foods. What you already logged stays in the diary.'), confirmText: t('Delete'), danger: true,
    onConfirm: () => { update(s => { s.foods = withStamped(s.foods, id, null) }); close() },
  })
  return <>
    <h3>{id ? t('Edit recipe') : t('New recipe')}</h3>
    <TextField value={name} onChange={e => setName(e.target.value)} placeholder={t('Name, like “Chicken and rice”')} aria-label={t('Name')} maxLength={80} />
    <div className="nu-form">
      <label className="nu-field"><span>{t('Servings')}</span>
        <span className="measure-input"><NumberField decimal={false} value={servings} onChange={setServings} aria-label={t('Servings')} /></span>
      </label>
    </div>
    <h4 className="sec">{t('Ingredients')}</h4>
    {items.length > 0 && <div className="sect-b">{items.map((x, i) => <Row key={i} title={x.name} subtitle={kcalText(entryTotals({ per: x.per, amount: x.amount || 0 }).kcal)}>
      <span className="measure-input" style={{ width: 110, flex: "none" }}><NumberField value={x.amount} onChange={setAmount(i)} aria-label={x.name} /><i>{x.unit}</i></span>
      <button type="button" className="iconbtn" onClick={() => drop(i)} aria-label={t('Remove')}><Icon name="xmark" /></button>
    </Row>)}</div>}
    <div style={{ height: 8 }} />
    <SearchField value={q} onChange={e => setQ(e.target.value)} onClear={() => setQ('')} placeholder={t('Add an ingredient')} aria-label={t('Add an ingredient')} />
    {hits.length > 0 && <div className="sect-b">{hits.map((f, i) => <Row key={i} title={f.name} subtitle={kcalText(f.per.kcal) + ' / 100 ' + f.unit} accessory="chevron" onClick={() => add(f)} />)}</div>}
    {items.length > 0 && <div className="muted small" style={{ marginTop: 10 }}>
      {t('Whole recipe: {0}, {1} g.', kcalText(tot.kcal), fmtNum(tot.weight))} {t('Each serving: {0}, {1} protein.', kcalText(tot.kcal / per), gText(tot.p / per))}
    </div>}
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
    {id && <><div style={{ height: 8 }} /><Button variant="ghost" className="danger" icon="trash" onClick={remove}>{t('Delete')}</Button></>}
  </>
}
const recipeSheet = (id, food) => openSheet(close => <RecipeEditor id={id} food={food} close={close} />)

/** The next seven days, a favourite meal in any of their meals. */
function MealPlan({ close }) {
  useLang()
  const S = useStore(s => s.S)
  const today = todayISO()
  const plan = weekPlan(S, today)
  const favs = favsOf(S)
  const set = (d, m) => v => update(s => { s.mealPlan = withStamped(s.mealPlan, planKey(d, m), v ? { fav: v } : null) })
  const options = [{ value: '', label: t('Nothing planned') }, ...favs.map(f => ({ value: f.id, label: f.name + ' · ' + kcalText(f.totals.kcal) }))]
  return <>
    <h3>{t('Meal plan')}</h3>
    <div className="muted small" style={{ marginBottom: 10 }}>{t('Plan your favourite meals for the week, log them in one tap, and shop for them.')}</div>
    {!favs.length && <div className="empty small">{t('Save a meal as a favourite from its card first. Then plan it here.')}</div>}
    {favs.length > 0 && <>
      <Button icon="list" onClick={() => shoppingSheet()} disabled={!plannedCount(plan)}>{t('Shopping list')}</Button>
      {plan.map(day => <div key={day.d}>
        <h4 className="sec">{dayLabel(day.d)}</h4>
        <div className="sect-b">{MEALS.map(m => <SelectRow key={m} icon={MEAL_ICON[m]} iconTint="var(--orange)" title={t(MEAL_LABEL[m])} sheetTitle={t(MEAL_LABEL[m])}
          value={day.meals[m]?.id || ''} options={options} onChange={set(day.d, m)} />)}</div>
      </div>)}
    </>}
    <div style={{ height: 14 }} />
    <Button variant="ghost" onClick={close}>{t('Done')}</Button>
  </>
}
const mealPlanSheet = () => openSheet(close => <MealPlan close={close} />)

const SHOP_KEY = 'weighty_shop'
const readShop = () => { try { return JSON.parse(localStorage.getItem(SHOP_KEY) || '{}') || {} } catch { return {} } }

/** What the planned meals of the next seven days take, added up, with a tick for what is in the basket. */
function ShoppingList({ close }) {
  const S = useStore(s => s.S)
  const list = shoppingList(weekPlan(S, todayISO(), PLAN_DAYS))
  const [got, setGot] = useState(readShop)
  const flip = k => setGot(o => { const n = { ...o }; if (n[k]) delete n[k]; else n[k] = true; try { localStorage.setItem(SHOP_KEY, JSON.stringify(n)) } catch { /* private mode */ } return n })
  const text = list.map(x => '- ' + x.name + ': ' + fmtNum(x.amount) + ' ' + x.unit).join('\n')
  const copy = () => navigator.clipboard?.writeText(text).then(() => toast(t('Copied'))).catch(() => {})
  const clear = () => { setGot({}); try { localStorage.removeItem(SHOP_KEY) } catch { /* private mode */ } }
  return <>
    <h3>{t('Shopping list')}</h3>
    <div className="muted small" style={{ marginBottom: 10 }}>{t('Everything your planned meals of the next 7 days take.')}</div>
    {list.length ? <div className="sect-b">{list.map(x => <button key={x.key} type="button" className={'nu-supp' + (got[x.key] ? ' on' : '')} onClick={() => flip(x.key)} aria-pressed={!!got[x.key]}>
      <span className="nu-check"><Icon name={got[x.key] ? 'checkCircle' : 'dot'} /></span>
      <span className="grow"><span className="tt">{x.name}</span><span className="ss">{fmtNum(x.amount) + ' ' + x.unit}</span></span>
    </button>)}</div> : <div className="empty small">{t('Nothing planned yet.')}</div>}
    <div className="nu-actions">
      <Button size="sm" icon="copy" onClick={copy} disabled={!list.length}>{t('Copy list')}</Button>
      <Button size="sm" variant="ghost" icon="reset" onClick={clear}>{t('Clear ticks')}</Button>
    </div>
    <div style={{ height: 8 }} />
    <Button variant="ghost" onClick={close}>{t('Done')}</Button>
  </>
}
const shoppingSheet = () => openSheet(close => <ShoppingList close={close} />)

/** The meals planned for the day and not logged yet, each logged in one tap. */
function PlannedCard({ S, d, meals }) {
  const favs = favsOf(S)
  const due = MEALS.map(m => [m, plannedFav(S, d, m, favs)]).filter(([m, f]) => f && !meals[m].length)
  if (!due.length) return null
  const log = (m, fav) => {
    update(s => { for (const [id, e] of favEntries(fav, { d, meal: m, newId: uid })) s.foodLog = withStamped(s.foodLog, id, e) })
    toast(t('{0} added', fav.name))
  }
  return <div className="card">
    <CardHead icon="calendar" tint="var(--orange)" title={t('Planned meals')}
      action={due.length > 1 ? <Button size="sm" variant="ghost" icon="check" onClick={() => due.forEach(([m, f]) => log(m, f))}>{t('Log all')}</Button> : null} />
    <div className="sect-b">{due.map(([m, f]) => <Row key={m} icon={MEAL_ICON[m]} iconTint="var(--orange)" title={f.name} subtitle={t(MEAL_LABEL[m]) + ' · ' + kcalText(f.totals.kcal)}>
      <Button size="sm" icon="plus" onClick={() => log(m, f)}>{t('Log')}</Button>
    </Row>)}</div>
  </div>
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
    <div className="nu-actions">
      <Button size="sm" icon="plus" onClick={() => foodEditorSheet()}>{t('New food')}</Button>
      <Button size="sm" icon="note" onClick={() => recipeSheet()}>{t('New recipe')}</Button>
    </div>
    <div style={{ height: 12 }} />
    {own.length ? <div className="sect-b">{own.map(f => <Row key={f.id} icon={f.recipe ? 'note' : undefined} title={f.name}
      subtitle={f.recipe ? t('Recipe') + ' · ' + t('Servings: {0}', fmtNum(f.recipe.servings)) + ' · ' + kcalText(f.per.kcal * f.serving / 100) + ' / ' + t('1 serving')
        : [f.brand, kcalText(f.per.kcal) + ' / 100 ' + f.unit].filter(Boolean).join(' · ')}
      accessory="chevron" onClick={() => (f.recipe ? recipeSheet(f.id, f) : foodEditorSheet(f.id, f))} />)}</div>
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
  const kg = weightKg(S)
  const saved = modeOf(S)
  const [mode, setMode] = useState(saved?.mode || 'maintain')
  // Weighty: a smart scale's lean mass, when there is a recent one (lib/scale.js).
  const lean = leanKgOf(S)
  const comp = scaleCompOf(S)
  const [useLean, setUseLean] = useState(saved ? saved.lean || !saved.leanKg && lean > 0 : lean > 0)
  const kgMaint = kg ? Math.round(kg * MAINT_PER_KG / 10) * 10 : 2400
  const [maint, setMaint] = useState(saved?.maint || (useLean && lean > 0 ? leanMaint(lean) : kgMaint))
  // Without a maintenance of your own, switching the scale on or off changes the guess with it.
  const toggleLean = on => { setUseLean(on); if (!saved?.maint) setMaint(on ? leanMaint(lean) : kgMaint) }
  const [kgIn, setKgIn] = useState(kg || 75)
  const [auto, setAuto] = useState(saved ? saved.auto : true)
  const [active, setActive] = useState(S.nutritionActive !== false)
  const leanIn = useLean ? lean : 0
  const fill = () => setV(o => ({ ...o, ...goalsForMode({ mode, kg: kgIn, maint, water: o.water, lean: leanIn }) }))
  const set = k => x => setV(o => ({ ...o, [k]: x }))
  const setA = k => x => setAdj(o => ({ ...o, [k]: x }))
  const split = () => setV(o => ({ ...o, ...macrosFromSplit(o.kcal, { p: 30, c: 40, f: 30 }) }))
  const fromMacros = macroKcal(v)
  const save = () => {
    update(s => {
      s.nutritionGoals = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.max(0, Math.round(Number(x) || 0))]))
      s.nutritionDayAdjust = Object.fromEntries(Object.entries(adj).map(([k, x]) => [k, k === 'cycle' ? x === true : Math.min(ADJUST_MAX, Math.max(0, Math.round(Number(x) || 0)))]))
      s.nutritionMode = { mode, maint: Math.max(0, Math.round(Number(maint) || 0)), kg: Math.max(0, Math.round((Number(kgIn) || 0) * 10) / 10), auto, lean: leanIn > 0, leanKg: leanIn }
      s.nutritionActive = active
    })
    close()
    toast(t('Goals saved'))
  }
  return <>
    <h3>{t('Daily goals')}</h3>
    <h4 className="sec">{t('Your goal')}</h4>
    <Segmented value={mode} onChange={setMode} options={MODES.map(m => ({ value: m, label: t(MODE_LABEL[m]) }))} />
    <div className="nu-form">
      <label className="nu-field"><span>{t('Body weight')}</span>
        <span className="measure-input"><NumberField value={kgIn} onChange={setKgIn} aria-label={t('Body weight')} /><i>kg</i></span>
      </label>
      <label className="nu-field"><span>{t('Maintenance')}</span>
        <span className="measure-input"><NumberField decimal={false} value={maint} onChange={setMaint} aria-label={t('Maintenance')} /><i>kcal</i></span>
      </label>
    </div>
    <div className="muted small" style={{ marginTop: 6 }}>{t('Cut: 15% under maintenance. Bulk: 10% over. Protein and fat follow your weight, the rest is carbs.')}</div>
    <div style={{ height: 8 }} />
    <Button size="sm" icon="calculator" onClick={fill}>{t('Fill in the goals')}</Button>
    <div className="sect-b" style={{ marginTop: 10 }}>
      {lean > 0 && <Row icon="scale" iconTint="var(--purple)" title={t('Use lean mass from the scale')}
        subtitle={t('Lean mass {0} kg, weighed {1}. Protein and maintenance are worked out from it.', fmtNum(lean), fmtDate(isoOf(new Date(comp.t)), true))}>
        <Switch checked={useLean} onChange={toggleLean} aria-label={t('Use lean mass from the scale')} />
      </Row>}
      <Row icon="scale" iconTint="var(--green)" title={t('Follow my weight')} subtitle={t('When your weight moves half a kilo or more, calories and macros are made again for your goal.')}>
        <Switch checked={auto} onChange={setAuto} aria-label={t('Follow my weight')} />
      </Row>
      <Row icon="watch" iconTint="var(--red)" title={t('Add active calories')} subtitle={t('What your watch burned today goes on top of the calorie goal, as carbs.')}>
        <Switch checked={active} onChange={setActive} aria-label={t('Add active calories')} />
      </Row>
    </div>
    <h4 className="sec">{t('Each day')}</h4>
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
    <div className="nu-form">
      <label className="nu-field"><span>{t('More water on training days')}</span>
        <span className="measure-input"><NumberField decimal={false} value={adj.water} onChange={setA('water')} aria-label={t('More water on training days')} /><i>ml</i></span>
      </label>
    </div>
    <div className="sect-b" style={{ marginTop: 10 }}>
      <Row icon="repeat" iconTint="var(--yellow)" title={t('Carb cycling')} subtitle={t('A quarter more carbs on training days, a quarter less on rest days. Fat moves the other way.')}>
        <Switch checked={adj.cycle} onChange={on => setAdj(o => ({ ...o, cycle: on }))} aria-label={t('Carb cycling')} />
      </Row>
    </div>
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
  </>
}

const goalsSheet = () => openSheet(close => <Goals close={close} />)

// The water goal on its own: the one goal people change often, one tap from the water card.
function WaterGoal({ close }) {
  const S = useStore(s => s.S)
  const [ml, setMl] = useState(goalsOf(S).water || DEFAULT_GOALS.water)
  const [btns, setBtns] = useState(() => { const w = waterStepsOf(S); return [w[0] ?? null, w[1] ?? null, w[2] ?? null] })
  const save = () => {
    update(s => {
      s.nutritionGoals = { ...goalsOf({ nutritionGoals: s.nutritionGoals }), water: Math.min(WATER_GOAL_MAX, Math.max(WATER_GOAL_MIN, Math.round(Number(ml) || 0))) }
      const list = btns.map(v => Math.round(Number(v) || 0)).filter(v => v >= WATER_STEP_MIN && v <= WATER_STEP_MAX)
      s.waterSteps = list.length ? list : null
    })
    close()
    toast(t('Goals saved'))
  }
  return <>
    <h3>{t('Water per day')}</h3>
    <p className="muted small">{t('How much water you want to drink each day.')}</p>
    <Stepper value={ml} min={WATER_GOAL_MIN} max={WATER_GOAL_MAX} step={250} decimal={false} unit="ml" ariaLabel={t('Water per day')} onChange={setMl} />
    <div className="nu-actions">
      {WATER_GOAL_CHOICES.map(x => <Button key={x} size="sm" variant={x === ml ? 'primary' : undefined} onClick={() => setMl(x)}>{fmtNum(x / 1000)} L</Button>)}
    </div>
    <h4 className="sec">{t('Quick buttons')}</h4>
    <div className="nu-form">
      {btns.map((v, i) => <label className="nu-field" key={i}><span>{t('Button {0}', i + 1)}</span>
        <span className="measure-input"><NumberField nullable decimal={false} value={v} onChange={x => setBtns(b => b.map((y, j) => (j === i ? x : y)))} aria-label={t('Button {0}', i + 1)} /><i>ml</i></span>
      </label>)}
    </div>
    <div className="muted small" style={{ marginTop: 6, marginBottom: 10 }}>{t('Up to three amounts, from 50 to 2000 ml. Leave one empty to drop it. The first is also the minus button.')}</div>
    <Button variant="primary" onClick={save}>{t('Save')}</Button>
  </>
}
const waterGoalSheet = () => openSheet(close => <WaterGoal close={close} />)

// Which meals show and in what order (S.mealTabs, lib/nutrition.js mealTabsOf). A hidden meal still
// shows on a day it has food, and day totals always count every meal.
function MealsArrange({ close }) {
  const S = useStore(s => s.S)
  const { order, hidden } = mealTabsOf(S)
  const save = (o, h) => update(s => { s.mealTabs = { order: o, hidden: h } })
  const move = (i, by) => { const o = [...order]; const [x] = o.splice(i, 1); o.splice(i + by, 0, x); save(o, hidden) }
  const show = (k, on) => save(order, on ? hidden.filter(x => x !== k) : [...hidden, k])
  return <>
    <h3>{t('Arrange meals')}</h3>
    <div className="list">{order.map((k, i) => <div key={k} className="item nu-arr">
      <Icon name={MEAL_ICON[k]} />
      <div className="grow"><div className={'tt' + (hidden.includes(k) ? ' dim' : '')}>{t(MEAL_LABEL[k])}</div></div>
      <button type="button" className="iconbtn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Move up')}><Icon name="chevronUp" /></button>
      <button type="button" className="iconbtn" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={t('Move down')}><Icon name="chevronDown" /></button>
      <Switch checked={!hidden.includes(k)} onChange={on => show(k, on)} aria-label={t('Show') + ' ' + t(MEAL_LABEL[k])} />
    </div>)}</div>
    <div className="muted small" style={{ marginTop: 8 }}>{t('A hidden meal still shows on a day you logged food in it.')}</div>
    <div style={{ height: 10 }} />
    <Button variant="primary" onClick={close}>{t('Done')}</Button>
  </>
}
const mealsSheet = () => openSheet(close => <MealsArrange close={close} />)

function SuppEditor({ id, supp, close }) {
  const [name, setName] = useState(supp?.name || '')
  const [dose, setDose] = useState(supp?.dose || '')
  const [when, setWhen] = useState(supp?.when || 'morning')
  const [time, setTime] = useState(supp?.time || '')
  const S0 = useStore.getState().S
  const stock0 = supp?.id ? suppStock(S0, { ...supp, id }, todayISO()) : null
  const [stock, setStock] = useState(stock0 ? stock0.left : null)
  const [days, setDays] = useState(() => new Set(supp?.days?.length ? supp.days : [0, 1, 2, 3, 4, 5, 6]))
  const flipDay = d => setDays(old => { const n = new Set(old); if (n.has(d)) { if (n.size > 1) n.delete(d) } else n.add(d); return n })
  const save = () => {
    if (!name.trim()) { toast(t('Give it a name')); return }
    // A changed count starts again from today; the same count keeps counting from where it was.
    const sameStock = stock0 && stock === stock0.left
    const clean = readSupp({
      name, dose, when, time: time || undefined, days: days.size < 7 ? [...days] : undefined, order: supp?.order ?? Date.now(),
      ...(stock > 0 ? (sameStock ? { stock: supp.stock, stockFrom: supp.stockFrom } : { stock: Math.round(stock), stockFrom: todayISO() }) : {}),
    })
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
    <div className="nu-form">
      <label className="nu-field"><span>{t('Doses left in the pack')}</span>
        <span className="measure-input"><NumberField nullable decimal={false} value={stock} onChange={setStock} aria-label={t('Doses left in the pack')} /></span>
      </label>
    </div>
    <div className="muted small" style={{ margin: '6px 0 12px' }}>{t('Counts down each time you tick it off, and warns you a week before it runs out.')}</div>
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
    {list.length ? <div className="sect-b">{list.map(s => { const st = suppStock(S, s, todayISO()); return <Row key={s.id} icon="pill" iconTint="var(--purple)" title={s.name}
      subtitle={[s.dose, s.time || t(SUPP_TIME_LABEL[s.when]), s.days ? s.days.map(d => t(DAYS[d])).join(' ') : null, st ? t('{0} left', fmtNum(st.left)) : null].filter(Boolean).join(' · ')} accessory="chevron" onClick={() => suppEditorSheet(s.id, s)} /> })}</div>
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
      s.nutritionReminders = Object.fromEntries(['water', 'supps', 'protein', 'meals'].map(k => [k, { ...cur[k], ...(patch[k] || {}) }]))
    })
    // On the phone the alerts are queued at once, asking for permission the first time.
    const turnedOn = Object.values(patch).some(x => x?.on === true)
    if (MOBILE) syncReminder({ ...useStore.getState().S }, turnedOn).then(ok => { if (turnedOn && ok === false) toast(t('Allow notifications for Weighty in your phone’s settings.')) }).catch(() => {})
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
    <div className="sect-b" style={{ margin: '6px 0 8px' }}>
      <Row icon="target" iconTint="var(--blue)" title={t('Protein reminder')} subtitle={t('Only when you are still short of your protein goal.')}>
        <Switch checked={r.protein.on} onChange={on => save({ protein: { on } })} aria-label={t('Protein reminder')} />
      </Row>
      {r.protein.on && <Row icon="clock" iconTint="var(--indigo)" title={t('At')}>
        <input type="time" className="timef" value={r.protein.at} aria-label={t('At')} onChange={e => e.target.value && save({ protein: { at: e.target.value } })} />
      </Row>}
      <Row icon="dumbbell" iconTint="var(--green)" title={t('Before and after training')} subtitle={t('An hour before a workout planned at a time, and 90 minutes after it.')}>
        <Switch checked={r.meals.on} onChange={on => save({ meals: { on } })} aria-label={t('Before and after training')} />
      </Row>
    </div>
    <div className="muted small" style={{ margin: '4px 4px 14px', lineHeight: 1.45 }}>
      {MOBILE ? t('Comes from this phone, even offline.') : t('Alerts ring only in the phone app. Here you still see the day’s agenda.')}
    </div>
    <Button variant="ghost" onClick={close}>{t('Done')}</Button>
  </>
}

const remindersSheet = () => openSheet(close => <Reminders close={close} />)

const AG_ICON = { water: 'drop', supp: 'pill', protein: 'target', pre: 'dumbbell', post: 'dumbbell' }
/** The meal a time of day falls in, for adding food from the agenda. */
const mealAt = m => (m < 9 * 60 + 30 ? 'breakfast' : m < 12 * 60 ? 'morningSnack' : m < 15 * 60 ? 'lunch' : m < 18 * 60 + 30 ? 'snacks' : m < 21 * 60 + 30 ? 'dinner' : 'eveningSnack')

function AgendaCard({ S, d }) {
  const label = it => it.kind === 'water' ? t('A glass of water')
    : it.kind === 'protein' ? (it.done ? t('Protein goal reached') : t('{0} g of protein to go', fmtNum(it.left)))
    : it.kind === 'pre' ? t('Eat before {0}', it.name || t('Workout'))
    : it.kind === 'post' ? t('Eat after {0}', it.name || t('Workout'))
    : it.name + (it.dose ? ' · ' + it.dose : '')
  const items = agendaOn(S, d)
  const r = remindersOf(S)
  const toggleSupp = id => update(s => { s.suppLog = withSuppTaken(s.suppLog, d, id, !suppTaken(s, d, id)) })
  const now = new Date()
  const nowMin = d === todayISO() ? now.getHours() * 60 + now.getMinutes() : -1
  return <div className="card">
    <CardHead icon="clock" tint="var(--indigo)" title={t('Agenda')}
      sub={anyNutritionOn(r) ? t('Reminders on') : t('Reminders off')}
      action={<Button size="sm" variant="ghost" icon="bell" onClick={remindersSheet}>{t('Reminders')}</Button>} />
    {items.length ? <div className="nu-agenda">{items.map((it, i) => {
      const late = !it.done && it.at != null && nowMin >= 0 && it.at < nowMin
      return <button key={i} type="button" className={'nu-ag' + (it.done ? ' done' : '') + (late ? ' late' : '')}
        onClick={() => (it.kind === 'supp' ? toggleSupp(it.id) : it.kind === 'water' ? update(s => { s.water = withWater(s.water, d, waterOn(s, d) + waterStepsOf(s)[0]) }) : addFoodSheet(d, it.kind === 'protein' ? 'snacks' : mealAt(it.at)))}
        aria-label={label(it)}>
        <span className="nu-ag-t">{it.at == null ? '–' : hhmm(it.at)}</span>
        <Icon name={AG_ICON[it.kind]} />
        <span className="grow">{label(it)}</span>
        <Icon name={it.done ? 'checkCircle' : it.kind === 'supp' ? 'dot' : 'plus'} />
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

  const vit = useVitalsDay(d)
  const goals = goalsOn(S, d, { active: vit.kcal })
  const meals = mealsOn(S, d)
  const steps = waterStepsOf(S)
  const total = sumTotals(MEALS.flatMap(m => meals[m]).map(entryTotals))
  const left = goals.kcal - total.kcal
  const water = waterOn(S, d)
  const supps = supplementsOf(S)
  const week = averageTotals(S, shiftDay(today, -6), today)
  const mode = modeOf(S)
  const stocks = Object.fromEntries(supps.map(s => [s.id, suppStock(S, s, today)]))

  const addWater = ml => update(s => { s.water = withWater(s.water, d, waterOn(s, d) + ml) })
  const toggleSupp = id => update(s => { s.suppLog = withSuppTaken(s.suppLog, d, id, !suppTaken(s, d, id)) })

  return <div className="narrow nu-page">
    <div className="hdr">
      <button className="iconbtn" data-back="/home" onClick={() => nav('/home')} aria-label={t('Home')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginInlineStart: 12 }}><h1>{t('Nutrition')}</h1><div className="sub">{t('Food, supplements and water')}</div></div>
      <button className="iconbtn" onClick={mealPlanSheet} aria-label={t('Meal plan')} title={t('Meal plan')}><Icon name="calendar" /></button>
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
      {mode && <div className="muted small nu-dayadj"><Icon name="target" />{t('Goal: {0}', t(MODE_LABEL[mode.mode]))}{mode.auto ? ' · ' + t('follows your weight') : ''}</div>}
      {goals.active > 0 && <div className="muted small nu-dayadj"><Icon name="watch" />{t('Goal {0} + {1} active from your watch', fmtNum(goals.kcal - goals.active), fmtNum(goals.active))}</div>}
      {goals.day && goals.delta !== 0 && <div className="muted small nu-dayadj">
        <Icon name={goals.day === 'train' ? 'dumbbell' : 'moon'} />
        {goals.day === 'train' ? t('Training day: {0}', '+' + kcalText(goals.delta)) : t('Rest day: {0}', '−' + kcalText(-goals.delta))}
      </div>}
      {goals.cycle && goals.day && <div className="muted small nu-dayadj"><Icon name="repeat" />{goals.day === 'train' ? t('Carb cycling: high-carb day') : t('Carb cycling: low-carb day')}</div>}
      <div className="nu-macros">
        {[['p', t('Protein'), 'var(--blue)'], ['c', t('Carbs'), 'var(--yellow)'], ['f', t('Fat'), 'var(--purple)']].map(([k, label, color]) =>
          <div key={k}>
            <div className="row between small"><span>{label}</span><span className="muted">{fmtNum(Math.round(total[k]))} / {fmtNum(goals[k])} g</span></div>
            <Bar value={total[k]} goal={goals[k]} color={color} />
          </div>)}
      </div>
      {week.days > 1 && <div className="muted small" style={{ marginTop: 10 }}>{t('Last 7 days: {0} a day on average, {1} protein.', kcalText(week.kcal), gText(week.p))}</div>}
    </div>

    <PlannedCard S={S} d={d} meals={meals} />

    {mealsShown(S, meals).map(m => <MealCard key={m} S={S} d={d} meal={m} entries={meals[m]} />)}
    <div className="nu-arrange"><Button size="sm" variant="ghost" icon="slider" onClick={mealsSheet}>{t('Arrange meals')}</Button></div>

    <AgendaCard S={S} d={d} />

    <div className="card">
      <CardHead icon="drop" tint="var(--blue)" title={t('Water')} sub={fmtNum(water) + ' / ' + fmtNum(goals.water) + ' ml'}
        action={<Button size="sm" variant="ghost" icon="target" onClick={waterGoalSheet}>{t('Goal')}</Button>} />
      <Bar value={water} goal={goals.water} color="var(--blue)" />
      <div className="nu-actions">
        {water > 0 && <Button size="sm" variant="ghost" icon="minus" onClick={() => addWater(-steps[0])} aria-label={t('Less water')} />}
        {steps.map(ml => <Button key={ml} size="sm" icon="plus" onClick={() => addWater(ml)}>{fmtNum(ml)} ml</Button>)}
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
          <span className="grow"><span className="tt">{s.name}</span><span className="ss">{[s.dose, t(SUPP_TIME_LABEL[s.when])].filter(Boolean).join(' · ')}</span>
            {stocks[s.id]?.low && <span className="ss nu-low">{stocks[s.id].left ? t('Running low: {0} left', fmtNum(stocks[s.id].left)) : t('Out of stock')}</span>}</span>
        </button>
      })}</div> : <div className="muted small">{t('Add what you take, then tick it off each day.')}</div>}
    </div>
  </div>
}

export default Nutrition
