import { describe, it, expect } from 'vitest'
import { pickWebBundle, runningBuild, WEB_ZIP } from './web-update.js'

const rel = (...names) => ({ assets: names.map(name => ({ name, browser_download_url: 'https://github.com/x/y/releases/download/t/' + name })) })

describe('web bundle updates', () => {
  it('takes the newest bundle for this native code only', () => {
    const list = [rel('Weighty.apk', 'web-30-abc1234.zip'), rel('web-31-def5678.zip'), rel('web-28-abc1234.zip')]
    expect(pickWebBundle(list, { native: 'abc1234', current: 20 })).toEqual({ build: 30, url: 'https://github.com/x/y/releases/download/t/web-30-abc1234.zip' })
    expect(pickWebBundle(list, { native: 'abc1234', current: 30 })).toBe(null)
    expect(pickWebBundle(list, { native: 'def5678', current: 20 })?.build).toBe(31)
    expect(pickWebBundle(list, { native: '', current: 0 })).toBe(null)
    expect(pickWebBundle([{ draft: true, ...rel('web-40-abc1234.zip') }], { native: 'abc1234', current: 0 })).toBe(null)
    expect(pickWebBundle(null, { native: 'abc1234' })).toBe(null)
  })
  it('reads only its own asset names', () => {
    expect(WEB_ZIP.test('web-12-0123abc.zip')).toBe(true)
    expect(WEB_ZIP.test('web-12-../x.zip')).toBe(false)
    expect(WEB_ZIP.test('Weighty.apk')).toBe(false)
  })
  it('runs the newer of the APK page and the downloaded one', () => {
    expect(runningBuild({ apkBuild: 20, active: 0 })).toBe(20)
    expect(runningBuild({ apkBuild: 20, active: 25 })).toBe(25)
    expect(runningBuild(null)).toBe(0)
  })

  it('downloads through the API link first, github.com second', () => {
    const r = { assets: [{ name: 'web-40-abc1234.zip', url: 'https://api.github.com/repos/x/y/releases/assets/9', browser_download_url: 'https://github.com/x/y/releases/download/t/web-40-abc1234.zip' }] }
    expect(pickWebBundle([r], { native: 'abc1234', current: 0 })).toEqual({ build: 40, url: 'https://api.github.com/repos/x/y/releases/assets/9', alt: 'https://github.com/x/y/releases/download/t/web-40-abc1234.zip' })
  })
})
