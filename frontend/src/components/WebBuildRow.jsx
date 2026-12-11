import { useEffect, useState } from 'react'
import { t } from '../lib/i18n.js'
import { useUI } from '../store/useUI.js'
import { checkWebUpdate, webUpdateInfo } from '../lib/web-update.js'
import { Row } from './ui.jsx'

// Weighty, Settings → About: the page's build (lib/web-update.js) and a tap to look for a newer
// one now, saying what came of it, so an update that does not arrive is no mystery.
export default function WebBuildRow() {
  const [info, setInfo] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { webUpdateInfo().then(setInfo).catch(() => {}) }, [])
  if (!info) return null
  const toast = (m, o) => useUI.getState().toast(m, { ...o, ms: 12000 })
  const look = async () => {
    if (busy) return
    if (info.pending > info.build) { info.apply(); return }
    setBusy(true)
    const r = await checkWebUpdate({ toast })
    setBusy(false)
    if (r === 'none') toast(t('You have the newest version.'))
    if (r === 'error') toast(t('The update could not be fetched. Try again on another network, like Wi-Fi.'))
    webUpdateInfo().then(setInfo).catch(() => {})
  }
  return <Row icon="repeat" iconTint="var(--green)" accessory="chevron" onClick={look}
    title={info.pending > info.build ? t('Restart to update') : t('Look for an update now')}
    subtitle={busy ? t('Checking…') : t('Build {0}', info.build)} />
}
