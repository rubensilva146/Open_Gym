// Weighty: app updates without downloading the APK again (Android).
//
// Every build of the app (.github/workflows/build-apps.yml) also publishes the page alone as a
// release asset named web-<build>-<native>.zip: <build> counts up with every build, <native> is
// the commit of the last change to the native code. The app takes a newer bundle only when its
// <native> is the one the installed APK was built with: a change to the native code (a new
// plugin, a new permission) still needs the new APK, and the page stays on what the APK can run.
//
// The download and the unpacking are native (WebBundlePlugin.java, no CORS and no big file in the
// WebView's memory); the bundle runs from the next start, or at once from the toast's Restart.
// The page says ready() once it has drawn: a bundle that never does is dropped at the next start.

import { t } from './i18n.js'
import { updateRepo } from './update.js'

export const WEB_ZIP = /^web-(\d{1,9})-([0-9a-f]{7,40})\.zip$/

/**
 * The newest bundle in `releases` (GitHub's list) newer than `current` and made for this APK's
 * native code, or null: { build, url }.
 */
export function pickWebBundle(releases, { native, current }) {
  if (!native) return null
  let best = null
  for (const r of Array.isArray(releases) ? releases : []) {
    if (!r || r.draft) continue
    for (const a of Array.isArray(r.assets) ? r.assets : []) {
      const m = WEB_ZIP.exec(String(a?.name || ''))
      if (!m) continue
      const build = Number(m[1])
      if (m[2] !== native || build <= (current || 0)) continue
      const url = String(a.browser_download_url || '')
      if (!url.startsWith('https://')) continue
      if (!best || build > best.build) best = { build, url }
    }
  }
  return best
}

/** The build the page runs now: the downloaded one, or the APK's own. */
export const runningBuild = info => Math.max(Number(info?.active) || 0, Number(info?.apkBuild) || 0)

async function plugin() {
  const { Capacitor, registerPlugin } = await import('@capacitor/core')
  if (Capacitor.getPlatform() !== 'android') return null
  return registerPlugin('WebBundle')
}

/** Looks for a newer page and readies it for the next start. Returns 'none', 'ready' or 'error'. */
export async function checkWebUpdate({ toast = null, fetchImpl = fetch } = {}) {
  try {
    const wb = await plugin()
    if (!wb) return 'none'
    const info = await wb.info()
    const current = Math.max(runningBuild(info), Number(info.pending) || 0)
    const res = await fetchImpl(`https://api.github.com/repos/${updateRepo()}/releases?per_page=15`, { headers: { Accept: 'application/vnd.github+json' } })
    if (!res.ok) return 'error'
    const next = pickWebBundle(await res.json(), { native: info.native, current })
    if (!next) return info.pending > runningBuild(info) ? 'ready' : 'none'
    await wb.install({ url: next.url, build: next.build })
    toast?.(t('An update is ready. It runs the next time you open the app.'), { action: t('Restart'), onAction: () => wb.apply() })
    return 'ready'
  } catch {
    return 'error'
  }
}

/** At start: say the page drew, then look for an update in the background. */
export async function startWebUpdates(toast) {
  const wb = await plugin().catch(() => null)
  if (!wb) return
  await wb.ready().catch(() => {})
  setTimeout(() => { checkWebUpdate({ toast }) }, 8000)
}

/** What Settings shows: the running build and whether one waits. */
export async function webUpdateInfo() {
  const wb = await plugin().catch(() => null)
  if (!wb) return null
  const info = await wb.info().catch(() => null)
  return info && { build: runningBuild(info), pending: Number(info.pending) || 0, fromDownload: (Number(info.active) || 0) > (Number(info.apkBuild) || 0), apply: () => wb.apply() }
}
