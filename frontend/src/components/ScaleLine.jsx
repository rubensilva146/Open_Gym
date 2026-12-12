// Weighty: under the Home weight, what the smart scale said at the last weigh-in: body fat and
// lean mass, each with its change since the weigh-in before (lib/scale.js, S.scaleComp).
import { t } from '../lib/i18n.js'
import { fmtNum } from '../lib/format.js'
import { scaleCompOf, scaleChange } from '../lib/scale.js'
import Icon from './Icon.jsx'

const LB = 2.20462

function Delta({ v, good }) {
  if (!v) return null
  return <span className="scl-d" style={{ color: good ? 'var(--green)' : 'var(--label-2)' }}>
    <Icon name={v > 0 ? 'arrowUp' : 'arrowDown'} />{fmtNum(Math.abs(v))}
  </span>
}

export default function ScaleLine({ S }) {
  const c = scaleCompOf(S)
  if (!c || (c.fat == null && c.lean == null)) return null
  const ch = scaleChange(c)
  const lb = S.unit === 'lb'
  const kg = v => (v == null ? null : Math.round((lb ? v * LB : v) * 10) / 10)
  return <div className="scl" data-scale-line>
    {c.fat != null && <span className="scl-i"><span className="scl-k">{t('Body fat')}</span> <b>{fmtNum(c.fat)} %</b> <Delta v={ch.fat} good={ch.fat < 0} /></span>}
    {c.lean != null && <span className="scl-i"><span className="scl-k">{t('Lean mass')}</span> <b>{fmtNum(kg(c.lean))} {lb ? 'lb' : 'kg'}</b> <Delta v={kg(ch.lean)} good={ch.lean > 0} /></span>}
  </div>
}
