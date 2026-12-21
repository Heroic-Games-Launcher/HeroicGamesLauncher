/**
 * @jest-environment jsdom
 */
import { GameInfo } from 'common/types'
import useGlobalState from 'frontend/state/GlobalStateV2'
import { GlobalState } from '../GlobalState'

const mockStores: Record<string, unknown> = {}

jest.mock('frontend/helpers/electronStores', () => {
  const names = [
    'configStore',
    'gogConfigStore',
    'gogInstalledGamesStore',
    'gogLibraryStore',
    'humbleBundleLibraryStore',
    'humbleBundleConfigStore',
    'libraryStore',
    'nileConfigStore',
    'nileLibraryStore',
    'itchioConfigStore',
    'itchioLibraryStore',
    'wineDownloaderInfoStore',
    'sideloadLibrary',
    'zoomConfigStore',
    'zoomInstalledGamesStore',
    'zoomLibraryStore',
    'steamConfigStore',
    'steamInstalledGamesStore',
    'steamLibraryStore',
    'gameOverridesStore'
  ]
  return Object.fromEntries(
    names.map((name) => [
      name,
      {
        get: (key: string, fallback: unknown) =>
          (
            globalThis as unknown as {
              __hglStores?: Record<string, Record<string, unknown>>
            }
          ).__hglStores?.[name]?.[key] ?? fallback,
        get_nodefault: (key: string) =>
          (
            globalThis as unknown as {
              __hglStores?: Record<string, Record<string, unknown>>
            }
          ).__hglStores?.[name]?.[key],
        set: jest.fn(),
        delete: jest.fn()
      }
    ])
  )
})

jest.mock('frontend/helpers', () => ({
  getGameInfo: jest.fn(),
  getLegendaryConfig: jest.fn()
}))

jest.mock('frontend/state/InstallProgress', () => ({
  clearInstallProgress: jest.fn()
}))

jest.mock('frontend/state/GlobalStateV2', () => ({
  __esModule: true,
  default: {
    getState: jest.fn()
  }
}))

const makeGame = (appName: string, runner: GameInfo['runner']): GameInfo =>
  ({
    app_name: appName,
    runner,
    title: appName,
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: true,
    canRunOffline: true
  }) as GameInfo

describe('GlobalState.updateGameOverrides', () => {
  it('applies overrides to every loaded library, including steam, itch.io and Humble', () => {
    const epicGame = makeGame('epic-game', 'legendary')
    const gogGame = makeGame('gog-game', 'gog')
    const amazonGame = makeGame('amazon-game', 'nile')
    const zoomGame = makeGame('zoom-game', 'zoom')
    const steamGame = makeGame('steam-game', 'steam')
    const itchGame = makeGame('itch-game', 'itchio')
    const humbleGame = makeGame('humble-game', 'humble-bundle')
    const sideloadGame = makeGame('sideload-game', 'sideload')

    mockStores.libraryStore = { library: [epicGame] }
    mockStores.gogLibraryStore = { games: [gogGame] }
    mockStores.gogInstalledGamesStore = { installed: [] }
    mockStores.nileLibraryStore = { library: [amazonGame] }
    mockStores.zoomLibraryStore = { games: [zoomGame] }
    mockStores.zoomInstalledGamesStore = { installed: [] }
    mockStores.steamLibraryStore = { games: [steamGame] }
    mockStores.steamInstalledGamesStore = { installed: [] }
    mockStores.itchioLibraryStore = { library: [itchGame] }
    mockStores.humbleBundleLibraryStore = { games: [humbleGame] }
    mockStores.sideloadLibrary = { games: [sideloadGame] }
    ;(globalThis as unknown as { __hglStores: typeof mockStores }).__hglStores =
      mockStores

    const setGameOverrides = jest.fn()
    ;(useGlobalState.getState as jest.Mock).mockReturnValue({
      gameOverrides: {},
      setGameOverrides
    })

    const instance = new GlobalState({
      children: null,
      i18n: {} as never,
      t: (() => '') as never
    })
    const setState = jest.fn()
    instance.setState = setState as never
    instance.state = {
      ...instance.state,
      steam: {
        ...instance.state.steam,
        library: [steamGame],
        enabled: true,
        users: [{ steamId: '123', username: 'Player' } as never]
      }
    }

    const overrides = {
      'epic-game': { title: 'Epic override' },
      'gog-game': { title: 'GOG override' },
      'amazon-game': { title: 'Amazon override' },
      'zoom-game': { title: 'Zoom override' },
      'steam-game': { title: 'Steam override', art_square: 'steam.png' },
      'itch-game': { title: 'Itch override' },
      'humble-game': { title: 'Humble override' },
      'sideload-game': { title: 'Sideload override' }
    }

    instance.updateGameOverrides(overrides)

    expect(setGameOverrides).toHaveBeenCalledWith(overrides)
    expect(setState).toHaveBeenCalledTimes(1)
    const update = setState.mock.calls[0][0]

    expect(update.epic.library[0].overrides).toEqual(overrides['epic-game'])
    expect(update.gog.library[0].overrides).toEqual(overrides['gog-game'])
    expect(update.amazon.library[0].overrides).toEqual(overrides['amazon-game'])
    expect(update.zoom.library[0].overrides).toEqual(overrides['zoom-game'])
    expect(update.steam.library[0].overrides).toEqual(overrides['steam-game'])
    expect(update.steam.enabled).toBe(true)
    expect(update.steam.users).toEqual([{ steamId: '123', username: 'Player' }])
    expect(update.itchio.library[0].overrides).toEqual(overrides['itch-game'])
    expect(update.humbleBundle.library[0].overrides).toEqual(
      overrides['humble-game']
    )
    expect(update.sideloadedLibrary[0].overrides).toEqual(
      overrides['sideload-game']
    )
  })
})
