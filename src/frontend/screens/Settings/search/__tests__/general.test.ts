import en from '../../../../../../public/locales/en/translation.json'
import { resolveSettingsSearchEntries, searchSettings } from '../index'

const translate = (key: string) =>
  key.split('.').reduce<unknown>((value, part) => {
    if (value && typeof value === 'object') {
      return (value as Record<string, unknown>)[part]
    }
    return undefined
  }, en) as string

describe('general settings search entries', () => {
  it('indexes and finds the show beta releases setting', () => {
    const entries = resolveSettingsSearchEntries('linux', translate)

    expect(entries).toContainEqual(
      expect.objectContaining({
        id: 'showBetaReleases',
        tab: 'general',
        section: 'Downloads',
        title: 'Show beta releases'
      })
    )

    const results = searchSettings(entries, 'beta releases')
    expect(results[0]).toMatchObject({ id: 'showBetaReleases' })
  })
})
