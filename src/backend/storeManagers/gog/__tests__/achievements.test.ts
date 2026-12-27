jest.mock('backend/storeManagers', () => ({
  libraryManagerMap: {
    gog: {
      getGameInfo: () => ({
        app_name: '1207658924',
        runner: 'gog',
        title: 'Gorogoa'
      })
    }
  }
}))

jest.mock('../../../utils', (): typeof import('../../../utils') => ({
  ...jest.requireActual<typeof import('../../../utils')>('../../../utils'),
  axiosClient: { get: jest.fn() } as never
}))

jest.mock('../user', () => ({
  GOGUser: {
    isLoggedIn: jest.fn(),
    getCredentials: jest.fn()
  }
}))

jest.mock('../electronStores', () => {
  const data = new Map<string, unknown>()
  const achievementStore = {
    __data: data,
    get: (key: string) => data.get(key),
    set: (key: string, value: unknown) => {
      data.set(key, value)
    },
    delete: (key: string) => {
      data.delete(key)
    }
  }
  return {
    achievementStore,
    configStore: undefined,
    installedGamesStore: undefined,
    playtimeSyncQueue: undefined,
    privateBranchesStore: undefined,
    syncStore: undefined
  }
})

import GOGGame from '../games'
import { GOGUser } from '../user'
import { achievementStore } from '../electronStores'
import { axiosClient } from '../../../utils'

const axiosGetMock = axiosClient.get as jest.Mock
const isLoggedInMock = GOGUser.isLoggedIn as jest.Mock
const getCredentialsMock = GOGUser.getCredentials as jest.Mock
const cacheData = (
  achievementStore as unknown as { __data: Map<string, unknown> }
).__data

function itemsForLocale(locale: string) {
  return [{ id: `achievement-${locale}`, name: `Name (${locale})` }]
}

describe('GOGGame.getAchievements', () => {
  beforeEach(() => {
    cacheData.clear()
    isLoggedInMock.mockReturnValue(true)
    getCredentialsMock.mockResolvedValue({
      user_id: 'user-1',
      access_token: 'token-1'
    })
    axiosGetMock.mockImplementation((_url: string, config: unknown) => {
      const locale = (config as { headers: Record<string, string> }).headers[
        'X-Gog-Lc'
      ]
      return Promise.resolve({ data: { items: itemsForLocale(locale) } })
    })
  })

  it('requests achievements with the normalized locale header', async () => {
    const game = new GOGGame('1207658924')

    const achievements = await game.getAchievements('pt_BR')

    expect(axiosGetMock).toHaveBeenCalledWith(
      expect.stringContaining('/1207658924/users/user-1/achievements'),
      {
        headers: {
          Authorization: 'Bearer token-1',
          'X-Gog-Lc': 'pt-BR'
        }
      }
    )
    expect(achievements).toEqual(itemsForLocale('pt-BR'))
  })

  it('defaults to en-US without a language', async () => {
    const game = new GOGGame('1207658924')

    await game.getAchievements()

    expect(
      (axiosGetMock.mock.calls[0][1] as { headers: Record<string, string> })
        .headers['X-Gog-Lc']
    ).toBe('en-US')
  })

  it('does not serve achievements in the wrong language from cache', async () => {
    const game = new GOGGame('1207658924')

    const portuguese = await game.getAchievements('pt_BR')
    // pt_BR and pt-BR normalize to the same locale and must reuse the cache
    const portugueseAgain = await game.getAchievements('pt-BR')
    expect(axiosGetMock).toHaveBeenCalledTimes(1)

    const english = await game.getAchievements('en-US')
    const portugueseAfterSwitch = await game.getAchievements('pt-BR')

    expect(portuguese).toEqual(itemsForLocale('pt-BR'))
    expect(portugueseAgain).toEqual(itemsForLocale('pt-BR'))
    expect(english).toEqual(itemsForLocale('en-US'))
    expect(portugueseAfterSwitch).toEqual(itemsForLocale('pt-BR'))
    // The single cached entry is replaced on a locale switch, so switching
    // back refetches instead of serving the wrong language.
    expect(axiosGetMock).toHaveBeenCalledTimes(3)
  })

  it('ignores cache entries stored before locales were tracked', async () => {
    cacheData.set('1207658924', itemsForLocale('en-US'))
    const game = new GOGGame('1207658924')

    const achievements = await game.getAchievements('pt_BR')

    expect(achievements).toEqual(itemsForLocale('pt-BR'))
    expect(axiosGetMock).toHaveBeenCalledTimes(1)
  })
})
