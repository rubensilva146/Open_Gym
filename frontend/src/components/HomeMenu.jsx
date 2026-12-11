import { t, tn } from '../lib/i18n.js'
import { todayISO, fmtNum } from '../lib/format.js'
import { isOn } from '../lib/modules.js'
import { SECTION_LABEL, SECTION_ICON, SECTION_TINT, dayPlanOf, routinesOf, sectionsToday } from '../lib/training-menu.js'
import { mealsOn, entryTotals, sumTotals, MEALS } from '../lib/nutrition.js'
import { goalsOn } from '../lib/nutrition-plus.js'
import Icon from './Icon.jsx'
import CardHead from './CardHead.jsx'
import { useVitalsDay } from './useVitalsDay.js'
import './HomeMenu.css'

// The main menu on Home (lib/training-menu.js): Today, with today's session and its Start (the
// rows Home hands in as `today`), then the sections, Strength, Cardio, Nutrition and Stretching,
// as a 2×2 grid, each with how its day goes (Weighty). Each opens its page (views/TrainingMenu.jsx).

const hhmm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')

function Tile({ id, sub, done, onClick }) {
  return <button type="button" className={'card hmenu-tile' + (done ? ' done' : '')} data-menu={id} onClick={onClick}>
    <span className="hmenu-ic" style={{ color: SECTION_TINT[id] }}><Icon name={done ? 'checkCircle' : SECTION_ICON[id]} /></span>
    <span className="hmenu-tt">{t(SECTION_LABEL[id])}</span>
    <span className="hmenu-ss">{sub}</span>
  </button>
}

function Sections({ S, nav }) {
  const iso = todayISO()
  const vit = useVitalsDay(iso)
  const day = sectionsToday(S, iso)
  const sub = section => {
    const x = day[section]
    if (x.left.length) return x.left.slice(0, 2).join(' · ')
    if (section === 'cardio' && x.km > 0) return t('{0} km today', fmtNum(x.km))
    if (x.done) return t('Done today')
    const n = routinesOf(S, section).length
    return n ? tn('{0} workout saved', '{0} workouts saved', n) : t('Nothing yet. Tap to create.')
  }
  const food = isOn(S, 'nutrition') ? (() => {
    const meals = mealsOn(S, iso)
    const kcal = sumTotals(MEALS.flatMap(m => meals[m]).map(entryTotals)).kcal
    return t('{0} of {1} kcal', fmtNum(Math.round(kcal)), fmtNum(goalsOn(S, iso, { active: vit.kcal }).kcal))
  })() : null
  return <div className="hmenu-grid">
    <Tile id="strength" sub={sub('strength')} done={day.strength.done && !day.strength.left.length} onClick={() => nav('/train/strength')} />
    <Tile id="cardio" sub={sub('cardio')} done={day.cardio.done && !day.cardio.left.length} onClick={() => nav('/train/cardio')} />
    {food != null && <Tile id="nutrition" sub={food} onClick={() => nav('/nutrition')} />}
    <Tile id="stretch" sub={sub('stretch')} done={day.stretch.done && !day.stretch.left.length} onClick={() => nav('/train/stretch')} />
  </div>
}

// The menu's cards for Home's arranged list (components/PageLayout.jsx), so each can be moved,
// folded or hidden like every other card: Today, then the sections grid.
export function homeMenuItems({ S, today, nav }) {
  const iso = todayISO()
  const day = dayPlanOf(S, iso)
  const left = day.filter(x => !x.done)
  const timed = left.filter(x => x.at != null)
  const todaySub = !day.length ? t('Nothing planned. Tap to plan.')
    : !left.length ? t('All done. Nice.')
    : timed.length ? timed.slice(0, 3).map(x => hhmm(x.at) + ' ' + x.name).join(' · ')
    : t('{0} of {1} still to do', left.length, day.length)
  return [
    { id: 'today', node: <div className="card tap-host hmenu-today" data-menu="today">
      <CardHead icon={SECTION_ICON.today} tint={SECTION_TINT.today} title={t(SECTION_LABEL.today)} sub={todaySub}
        open={{ onClick: () => nav('/train/today') }} action={<Icon name="chevronRight" className="chev" />} />
      {today}
    </div> },
    { id: 'sections', node: <Sections S={S} nav={nav} /> },
  ]
}
