import { useNavigate } from 'react-router-dom'
import { t } from '../lib/i18n.js'
import { fmtNum, todayISO } from '../lib/format.js'
import { dayTotals, goalsOf, progressOf, suppProgress, waterOn } from '../lib/nutrition.js'
import CardHead from './CardHead.jsx'
import Icon from './Icon.jsx'

// Today's food diary on Home (views/Nutrition.jsx): calories against the goal, protein, water and
// the supplements ticked off. The whole card opens the diary.
export default function NutritionHomeCard({ S }) {
  const nav = useNavigate()
  const d = todayISO()
  const total = dayTotals(S, d)
  const goals = goalsOf(S)
  const water = waterOn(S, d)
  const supp = suppProgress(S, d)
  const p = progressOf(total.kcal, goals.kcal)
  const left = goals.kcal - total.kcal
  const sub = [
    t('Protein') + ' ' + fmtNum(Math.round(total.p)) + ' / ' + fmtNum(goals.p) + ' g',
    t('Water') + ' ' + fmtNum(water) + ' ml',
    supp.total ? t('Supplements') + ' ' + supp.taken + '/' + supp.total : null,
  ].filter(Boolean).join(' · ')
  return <div className="card tap-host">
    <CardHead icon="apple" tint="var(--green)" eyebrow={t('Nutrition')}
      title={left >= 0 ? t('{0} kcal left', fmtNum(left)) : t('{0} kcal over', fmtNum(-left))}
      sub={sub} open={{ onClick: () => nav('/nutrition') }} action={<Icon name="chevronRight" className="chev" />} />
    <div className="nu-bar" aria-hidden="true" style={{ height: 7, borderRadius: 4, background: 'var(--surface-2)', overflow: 'hidden', marginTop: 8 }}>
      <i style={{ display: 'block', height: '100%', borderRadius: 4, width: Math.min(100, p * 100) + '%', background: p > 1.05 ? 'var(--orange)' : 'var(--green)' }} />
    </div>
  </div>
}
