import en from '../../../../../../public/locales/en/translation.json'
import { resolveSettingsSearchEntries, searchSettings } from '../index'

const translate = (key: string) =>
  key.split('.').reduce<unknown>((value, part) => {
    if (value && typeof value === 'object') {
      return (value as Record<string, unknown>)[part]
    }
    return undefined
  }, en) as string

const linuxEntries = resolveSettingsSearchEntries('linux', translate)
const macEntries = resolveSettingsSearchEntries('darwin', translate)
const winEntries = resolveSettingsSearchEntries('win32', translate)

describe('games settings search entries', () => {
  it('indexes the linux game defaults', () => {
    expect(linuxEntries).toContainEqual(
      expect.objectContaining({
        id: 'setWineVersion',
        tab: 'games_settings',
        panel: 'wine',
        title: 'Wine version'
      })
    )
    expect(linuxEntries).toContainEqual(
      expect.objectContaining({
        id: 'hdrMode',
        tab: 'games_settings',
        panel: 'wine',
        title: 'HDR'
      })
    )
    expect(linuxEntries).toContainEqual(
      expect.objectContaining({
        id: 'gamescopeHDRToggle',
        tab: 'games_settings',
        panel: 'gamescope',
        title: 'Enable HDR'
      })
    )
    expect(linuxEntries).toContainEqual(
      expect.objectContaining({
        id: 'esyncToggle',
        tab: 'games_settings',
        panel: 'legacy',
        title: 'Enable Esync (legacy)'
      })
    )
  })

  it('keeps mac-only rows out of the linux index', () => {
    expect(linuxEntries.some((entry) => entry.title === 'Enable Msync')).toBe(
      false
    )
    expect(
      linuxEntries.some((entry) => entry.title === 'Crossover/Wine version')
    ).toBe(false)
    expect(linuxEntries.some((entry) => entry.title === 'Enable HDR')).toBe(
      true
    )
  })

  it('indexes the mac game defaults', () => {
    expect(macEntries).toContainEqual(
      expect.objectContaining({
        id: 'setWineVersion',
        tab: 'games_settings',
        panel: 'wine',
        title: 'Crossover/Wine version'
      })
    )
    expect(macEntries).toContainEqual(
      expect.objectContaining({
        id: 'msyncToggle',
        tab: 'games_settings',
        panel: 'wine',
        title: 'Enable Msync'
      })
    )
    expect(macEntries.some((entry) => entry.title === 'Wine version')).toBe(
      false
    )
    expect(
      macEntries.some((entry) => entry.title === 'Enable Esync (legacy)')
    ).toBe(false)
  })

  it('keeps game defaults out of the windows index', () => {
    expect(winEntries.some((entry) => entry.tab === 'games_settings')).toBe(
      false
    )
  })

  it('finds game settings by title and keeps the target panel', () => {
    expect(searchSettings(linuxEntries, 'wine version')[0]).toMatchObject({
      id: 'setWineVersion',
      tab: 'games_settings',
      panel: 'wine'
    })
    expect(searchSettings(linuxEntries, 'hdr')[0]).toMatchObject({
      id: 'hdrMode',
      panel: 'wine'
    })
    expect(searchSettings(linuxEntries, 'wrapper command')[0]).toMatchObject({
      tab: 'games_settings',
      panel: 'advanced',
      title: 'Wrapper command:'
    })
    expect(
      searchSettings(linuxEntries, 'environment variables')[0]
    ).toMatchObject({
      id: 'new-env-key',
      panel: 'advanced'
    })
  })
})

describe('game settings panel names', () => {
  it('finds the game defaults panels by their tab labels', () => {
    for (const [query, panel] of [
      ['advanced', 'advanced'],
      ['gamescope', 'gamescope'],
      ['wine', 'wine'],
      ['legacy', 'legacy']
    ]) {
      const results = searchSettings(linuxEntries, query)
      expect(results.length).toBeGreaterThan(0)
      expect(results.some((entry) => entry.panel === panel)).toBe(true)
    }
  })

  it('keeps the panel aliases platform-aware', () => {
    expect(
      searchSettings(macEntries, 'wine').some((entry) => entry.panel === 'wine')
    ).toBe(true)
    expect(
      searchSettings(macEntries, 'advanced').some(
        (entry) => entry.panel === 'advanced'
      )
    ).toBe(true)
    expect(searchSettings(macEntries, 'gamescope')).toHaveLength(0)
    expect(searchSettings(winEntries, 'advanced')).toHaveLength(0)
  })
})
