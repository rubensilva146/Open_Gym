import { describe, it, expect } from 'vitest'
import { readState, musicLine } from './music.js'

describe('music', () => {
  it('cleans what the plugin says', () => {
    expect(readState({ access: true, title: '  Song ', artist: '', app: 'Spotify', playing: 1 }))
      .toEqual({ access: true, title: 'Song', artist: null, app: 'Spotify', playing: false })
    expect(readState(null)).toEqual({ access: false, title: null, artist: null, app: null, playing: false })
  })
  it('says the song, else the app, else nothing', () => {
    expect(musicLine({ title: 'Song', artist: 'Band' })).toBe('Song · Band')
    expect(musicLine({ title: 'Song', artist: null })).toBe('Song')
    expect(musicLine({ title: null, app: 'Spotify' })).toBe('Spotify')
    expect(musicLine({ title: null, app: null })).toBe(null)
    expect(musicLine(null)).toBe(null)
  })
})
