import { useNavigate } from 'react-router-dom'
import { t } from '../lib/i18n.js'
import { todayISO } from '../lib/format.js'
import { isOn } from '../lib/modules.js'
import { SECTION_LABEL, SECTION_ICON, SECTION_TINT, dayPlanOf, routinesOf, planItemsOf, sectionOfKind } from '../lib/training-menu.js'
import { goalsOf, mealsOn, entryTotals, sumTotals, MEALS } from '../lib/nutrition.js'
import Icon from './Icon.jsx'
import CardHead from './CardHead.jsx'
import './HomeMenu.css'

// The main menu at the top of Home (lib/training-menu.js): Today, with today's session and its
// Start (the rows Home hands in as `today`), then one big card each for Strength, Cardio,
// Stretching and Nutrition, the way the gym check-in card looks. Each opens its page
// (views/TrainingMenu.jsx).

const hhmm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')

function Folder({ id, sub, onClick }) {
  return <div className="card tap-host hmenu-card" data-menu={id}>
    <CardHead icon={SECTION_ICON[id]} tint={SECTION_TINT[id]} eyebrow={sub || undefined} title={t(SECTION_LABEL[id])}
      open={{ onClick }} action={<Icon name="chevronRight" className="chev" />} />
  </div>
}

export default function HomeMenu({ S, today }) {
  const nav = useNavigate()
  const iso = todayISO()
  const day = dayPlanOf(S, iso)
  const left = day.filter(x => !x.done)
  const timed = left.filter(x => x.at != null)
  const todaySub = !day.length ? t('Nothing planned. Tap to plan.')
    : !left.length ? t('All done. Nice.')
    : timed.length ? timed.slice(0, 3).map(x => hhmm(x.at) + ' ' + x.name).join(' · ')
    : t('{0} of {1} still to do', left.length, day.length)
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
    <div className="card hmenu-today" data-menu="today">
      <CardHead icon={SECTION_ICON.today} tint={SECTION_TINT.today} title={t(SECTION_LABEL.today)} sub={todaySub}
        open={{ onClick: () => nav('/train/today') }} action={<Icon name="chevronRight" className="chev" />} />
      {today}
    </div>
    <Folder id="strength" sub={count('strength')} onClick={() => nav('/train/strength')} />
    <Folder id="cardio" sub={count('cardio')} onClick={() => nav('/train/cardio')} />
    {food != null && <Folder id="nutrition" sub={food} onClick={() => nav('/nutrition')} />}
    <Folder id="stretch" sub={count('stretch')} onClick={() => nav('/train/stretch')} />
  </div>
}
