import { useNavigate } from 'react-router-dom'
import { t } from '../lib/i18n.js'
import { todayISO } from '../lib/format.js'
import { isOn } from '../lib/modules.js'
import { SECTION_LABEL, SECTION_ICON, SECTION_TINT, dayPlanOf, routinesOf, planItemsOf, sectionOfKind } from '../lib/training-menu.js'
import { goalsOf, mealsOn, entryTotals, sumTotals, MEALS } from '../lib/nutrition.js'
import Icon from './Icon.jsx'
import './HomeMenu.css'

// The main menu at the top of Home (lib/training-menu.js): Today's training, then a folder each
// for Strength, Cardio, Stretching and Nutrition. Each opens its page (views/TrainingMenu.jsx).

const hhmm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')

function Tile({ id, sub, onClick, wide }) {
  return <button type="button" className={'hmenu-tile' + (wide ? ' wide' : '')} data-menu={id} onClick={onClick}>
    <span className="hmenu-ic" style={{ background: SECTION_TINT[id] }}><Icon name={SECTION_ICON[id]} /></span>
    <span className="hmenu-txt"><span className="hmenu-tt">{t(SECTION_LABEL[id])}</span>{sub && <span className="hmenu-ss">{sub}</span>}</span>
    <Icon name="chevronRight" className="chev" />
  </button>
}

export default function HomeMenu({ S }) {
  const nav = useNavigate()
  const iso = todayISO()
  const day = dayPlanOf(S, iso)
  const left = day.filter(x => !x.done)
  const nextUp = left.find(x => x.at != null) || left[0]
  const todaySub = !day.length ? t('Nothing planned. Tap to plan.')
    : !left.length ? t('All done. Nice.')
    : [nextUp.at != null ? hhmm(nextUp.at) : null, nextUp.name].filter(Boolean).join(' · ') + (left.length > 1 ? ' · ' + t('+{0} more', left.length - 1) : '')
  const count = section => {
    const n = (section === 'cardio' ? 0 : routinesOf(S, section).length) + planItemsOf(S).filter(it => sectionOfKind(it.kind) === section).length
    return n ? t('{0} saved', n) : null
  }
  let food = null
  if (isOn(S, 'nutrition')) {
    const meals = mealsOn(S, iso)
    const kcal = sumTotals(MEALS.flatMap(m => meals[m]).map(entryTotals)).kcal
    food = t('{0} of {1} kcal', Math.round(kcal), goalsOf(S).kcal)
  }
  return <div className="hmenu" role="navigation" aria-label={t('Menu')}>
    <Tile id="today" wide sub={todaySub} onClick={() => nav('/train/today')} />
    <div className="hmenu-grid">
      <Tile id="strength" sub={count('strength')} onClick={() => nav('/train/strength')} />
      <Tile id="cardio" sub={count('cardio')} onClick={() => nav('/train/cardio')} />
      <Tile id="stretch" sub={count('stretch')} onClick={() => nav('/train/stretch')} />
      {food != null && <Tile id="nutrition" sub={food} onClick={() => nav('/nutrition')} />}
    </div>
  </div>
}
