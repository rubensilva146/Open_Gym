import { describe, it, expect, vi } from 'vitest'

// A Capacitor plugin answers every name with a native call, `then` included: a proxy like that,
// returned straight from an async function, broke every update check before it began.
const calls = []
const proxy = new Proxy({}, {
  get: (_, name) => (...args) => {
    calls.push(name)
    if (name === 'info') return Promise.resolve({ apkBuild: 34, native: 'abc1234', active: 0, pending: 0 })
    if (name === 'install' || name === 'ready') return Promise.resolve({})
    return Promise.reject(new Error(`WebBundle.${String(name)}() is not implemented on android`))
  },
})
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' }, registerPlugin: () => proxy }))
vi.mock('./i18n.js', () => ({ t: s => s }))

describe('web bundle plugin', () => {
  it('reads the plugin without awaiting the proxy itself', async () => {
    const { checkWebUpdate, webUpdateInfo } = await import('./web-update.js')
    const releases = [{ assets: [{ name: 'web-35-abc1234.zip', url: 'https://api.github.com/repos/x/y/releases/assets/1', browser_download_url: 'https://github.com/x/y/releases/download/t/web-35-abc1234.zip' }] }]
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => releases }))
    expect(await checkWebUpdate({ fetchImpl })).toBe('ready')
    expect(calls).toContain('install')
    expect(calls).not.toContain('then')
    expect((await webUpdateInfo())?.build).toBe(34)
  })
})
