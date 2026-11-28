import { pcgamingWikiUserAgent } from '../client'

describe('pcgamingWikiUserAgent', () => {
  it('names Heroic, its version and the repository', () => {
    expect(pcgamingWikiUserAgent('2.20.0')).toBe(
      'HeroicGamesLauncher/2.20.0 (https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher)'
    )
  })
})

describe('pcgwGet', () => {
  afterEach(() => jest.restoreAllMocks())

  function loadClient() {
    let loaded:
      | {
          pcgwGet: (typeof import('../client'))['pcgwGet']
          http: (typeof import('backend/utils'))['axiosClient']
        }
      | undefined
    jest.isolateModules(() => {
      loaded = {
        pcgwGet:
          jest.requireActual<typeof import('../client')>('../client').pcgwGet,
        http: jest.requireActual<typeof import('backend/utils')>(
          'backend/utils'
        ).axiosClient
      }
    })
    return loaded!
  }

  it('sends the Heroic user agent', async () => {
    const { pcgwGet, http } = loadClient()
    const get = jest
      .spyOn(http, 'get')
      .mockResolvedValueOnce({ data: { ok: true } })

    await pcgwGet('https://www.pcgamingwiki.com/w/api.php?action=query')

    const [url, config] = get.mock.calls[0]
    expect(url).toBe('https://www.pcgamingwiki.com/w/api.php?action=query')
    expect(config?.headers?.['User-Agent']).toMatch(
      /^HeroicGamesLauncher\/\S+ \(https:\/\/github\.com\/Heroic-Games-Launcher\/HeroicGamesLauncher\)$/
    )
  })
})
