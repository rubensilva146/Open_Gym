#!/usr/bin/env node
// Weighty: writes dist/web-build.json, { build, native }, for app updates without a new APK
// (lib/web-update.js, android WebBundle.java). WEB_BUILD and NATIVE_REV come from the CI build
// (.github/workflows/build-apps.yml); a local build gets 0 and '', and never takes a download.
import fs from 'node:fs'
import path from 'node:path'

const out = path.resolve(process.argv[2] || 'dist')
const build = Math.max(0, Math.floor(Number(process.env.WEB_BUILD) || 0))
const native = /^[0-9a-f]{7,40}$/.test(process.env.NATIVE_REV || '') ? process.env.NATIVE_REV : ''
fs.writeFileSync(path.join(out, 'web-build.json'), JSON.stringify({ build, native }) + '\n')
console.log(`web-build.json: build ${build}${native ? ', native ' + native : ''}`)
