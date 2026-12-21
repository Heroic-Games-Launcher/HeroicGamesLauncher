/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { GameInfo, WineInstallation } from 'common/types'
import type { ContextType, SettingsContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from 'frontend/screens/Settings/SettingsContext'
import GamesSettings from '..'

const mockNavigate = jest.fn()
const mockCloseSettingsModal = jest.fn()

jest.mock('react-i18next', () => {
  const t = (key: string, fallback?: string) =>
    typeof fallback === 'string' ? fallback : key
  return { useTranslation: () => ({ t }) }
})

jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate
}))

jest.mock('frontend/helpers', () => ({
  removeSpecialcharacters: (value: string) => value
}))

jest.mock('frontend/state/GlobalStateV2', () => ({
  __esModule: true,
  default: {
    keys: () => ({ closeSettingsModal: mockCloseSettingsModal })
  }
}))

jest.mock('frontend/screens/Settings/components', () => {
  const stub = () => null
  return new Proxy(
    { __esModule: true },
    {
      get: (target, prop) => {
        if (prop in target) return target[prop as keyof typeof target]
        return stub
      }
    }
  )
})

jest.mock('frontend/screens/Settings/components/Tools', () => () => null)
jest.mock('frontend/screens/Settings/components/DisableUMU', () => () => null)
jest.mock('frontend/screens/Settings/components/VerboseLogs', () => () => null)
jest.mock('frontend/screens/Settings/sections/SyncSaves', () => () => null)
jest.mock('frontend/screens/Settings/sections/FooterInfo', () => () => null)

const defaultWineVersion: WineInstallation = {
  bin: '/usr/bin/wine',
  name: 'Wine Default',
  type: 'wine'
}

const makeSideloadGame = (overrides: Partial<GameInfo> = {}): GameInfo => ({
  app_name: 'sideload-1',
  runner: 'sideload',
  title: 'Sideloaded game',
  art_square: 'https://example.com/square.png',
  art_cover: 'https://example.com/hero.png',
  install: {
    executable: 'C:\\Games\\game.exe',
    platform: 'Windows',
    install_path: 'C:\\Games'
  },
  is_installed: true,
  canRunOffline: true,
  ...overrides
})

type RenderOptions = {
  gameInfo?: GameInfo
  platform?: NodeJS.Platform
  isDefault?: boolean
  isNative?: boolean
  initialTab?: string
  onDirtyChange?: (dirty: boolean) => void
  onTitleSaved?: (title: string) => void
}

function renderSettings({
  gameInfo,
  platform = 'linux',
  isDefault = false,
  isNative = false,
  initialTab,
  onDirtyChange,
  onTitleSaved
}: RenderOptions = {}) {
  ;(window.api.isNative as jest.Mock).mockResolvedValue(isNative)
  const refreshLibrary = jest.fn().mockResolvedValue(undefined)
  const showDialogModal = jest.fn()
  const settingsContext = {
    getSetting: (key: string, fallback: unknown) =>
      key === 'wineVersion' ? defaultWineVersion : fallback,
    setSetting: jest.fn(),
    config: {},
    isDefault,
    appName: gameInfo?.app_name ?? 'default',
    runner: gameInfo?.runner,
    gameInfo,
    isMacNative: false,
    isLinuxNative: gameInfo?.install.platform === 'linux'
  } as SettingsContextType
  const context = {
    platform,
    isRTL: false,
    refreshLibrary,
    showDialogModal
  } as unknown as ContextType

  return {
    ...render(
      <ContextProvider.Provider value={context}>
        <SettingsContext.Provider value={settingsContext}>
          <GamesSettings
            initialTab={initialTab}
            onSideloadDirtyChange={onDirtyChange}
            onSideloadTitleSaved={onTitleSaved}
          />
        </SettingsContext.Provider>
      </ContextProvider.Provider>
    ),
    refreshLibrary,
    showDialogModal
  }
}

const tabLabels = () =>
  screen.getAllByRole('tab').map((tab) => tab.textContent?.trim())

beforeEach(() => {
  localStorage.clear()
  mockNavigate.mockReset()
  mockCloseSettingsModal.mockReset()
  Object.defineProperty(window, 'platform', {
    configurable: true,
    writable: true,
    value: 'linux'
  })
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      isNative: jest.fn().mockResolvedValue(false),
      steamgriddb: {
        hasApiKey: jest.fn().mockResolvedValue(true),
        searchGame: jest.fn().mockResolvedValue([]),
        getGrids: jest.fn().mockResolvedValue([]),
        getHeroes: jest.fn().mockResolvedValue([])
      },
      getProtonShortcuts: jest.fn().mockResolvedValue([]),
      addNewApp: jest.fn(),
      openDialog: jest.fn().mockResolvedValue(''),
      logError: jest.fn()
    }
  })
})

describe('GamesSettings sideload App tab', () => {
  it('opens a sideloaded executable on the App tab without any wizard', async () => {
    renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'linux',
      initialTab: 'app'
    })

    const appTab = screen.getByRole('tab', { name: 'App' })
    expect(appTab).toHaveAttribute('id', 'settings-games-app')
    expect(appTab).toHaveAttribute('aria-selected', 'true')
    expect(appTab).toHaveAttribute('aria-controls', 'settings-gamespanel-app')
    expect(tabLabels()).toEqual([
      'App',
      'Wine',
      'Other',
      'Advanced',
      'Gamescope',
      'Legacy'
    ])

    const panel = document.getElementById('settings-gamespanel-app')
    expect(panel).toHaveAttribute('role', 'tabpanel')
    expect(panel).toHaveAttribute('aria-labelledby', 'settings-games-app')
    expect(panel).not.toHaveAttribute('hidden')
    expect(
      screen.getByRole('heading', { name: 'App details' })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Launch' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Artwork' })).toBeInTheDocument()
    expect(screen.queryByText(/Are you adding a game/i)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Next|Finish|Back/ })
    ).not.toBeInTheDocument()
  })

  it('shows only the App content without a tablist for Browser sideloads', async () => {
    renderSettings({
      gameInfo: makeSideloadGame({
        app_name: 'sideload-browser',
        title: 'My web app',
        install: { executable: '', platform: 'Browser' },
        browserUrl: 'https://example.com'
      }),
      platform: 'linux',
      initialTab: 'app'
    })

    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    expect(document.querySelector('[role="tabpanel"]')).toBeNull()
    expect(screen.getByLabelText('App')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'App details' })
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Browser URL' })).toHaveValue(
      'https://example.com'
    )
    expect(screen.queryByRole('textbox', { name: 'Executable' })).toBeNull()
    expect(screen.queryByText('Detected software')).toBeNull()
  })

  it('has no App tab for non-sideload games or game defaults', () => {
    const { unmount } = renderSettings({
      gameInfo: {
        app_name: 'gog-1',
        runner: 'gog',
        title: 'A GOG game',
        art_square: '',
        art_cover: '',
        install: { executable: '', platform: 'Windows' },
        is_installed: true,
        canRunOffline: true
      } as GameInfo,
      platform: 'linux',
      initialTab: 'advanced'
    })

    expect(screen.queryByRole('tab', { name: 'App' })).toBeNull()
    expect(screen.queryByText('App details')).toBeNull()
    unmount()

    renderSettings({
      platform: 'linux',
      isDefault: true,
      initialTab: 'advanced'
    })

    expect(screen.queryByRole('tab', { name: 'App' })).toBeNull()
    expect(screen.queryByText('App details')).toBeNull()
  })
})

describe('GamesSettings tab order per platform', () => {
  it('orders Linux tabs and hides Wine/Legacy for native entries', async () => {
    const { unmount } = renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'linux',
      isNative: false,
      initialTab: 'app'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual([
        'App',
        'Wine',
        'Other',
        'Advanced',
        'Gamescope',
        'Legacy'
      ])
    )
    unmount()

    renderSettings({
      gameInfo: makeSideloadGame({
        install: { executable: '/games/game', platform: 'linux' }
      }),
      platform: 'linux',
      isNative: true,
      initialTab: 'app'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual(['App', 'Other', 'Advanced', 'Gamescope'])
    )
    expect(screen.queryByRole('tab', { name: 'Wine' })).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Legacy' })).toBeNull()
  })

  it('orders Windows host tabs with App first', async () => {
    renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'win32',
      initialTab: 'app'
    })

    await waitFor(() => expect(tabLabels()).toEqual(['App', 'Advanced']))
  })

  it('orders macOS tabs and hides Wine/Other for native entries', async () => {
    const { unmount } = renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'darwin',
      isNative: false,
      initialTab: 'app'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual(['App', 'Wine', 'Other', 'Advanced'])
    )
    unmount()

    renderSettings({
      gameInfo: makeSideloadGame({
        install: { executable: '/Applications/Game.app', platform: 'Mac' }
      }),
      platform: 'darwin',
      isNative: true,
      initialTab: 'app'
    })
    await waitFor(() => expect(tabLabels()).toEqual(['App', 'Advanced']))
  })
})

describe('GamesSettings single-tab non-sideload runners', () => {
  it('keeps the tablist and a labelled Advanced panel when only one tab shows', async () => {
    renderSettings({
      gameInfo: {
        app_name: 'itch-1',
        runner: 'itchio',
        title: 'An itch.io game',
        art_square: '',
        art_cover: '',
        install: { executable: '', platform: 'Windows' },
        is_installed: true,
        canRunOffline: true
      } as GameInfo,
      platform: 'win32',
      initialTab: 'advanced'
    })

    expect(screen.getByRole('tablist')).toBeInTheDocument()
    expect(tabLabels()).toEqual(['Advanced'])

    const tab = screen.getByRole('tab', { name: 'Advanced' })
    expect(tab).toHaveAttribute('id', 'settings-games-advanced')
    expect(tab).toHaveAttribute('aria-selected', 'true')
    expect(tab).toHaveAttribute('aria-controls', 'settings-gamespanel-advanced')

    const panel = document.getElementById('settings-gamespanel-advanced')
    expect(panel).toHaveAttribute('role', 'tabpanel')
    expect(panel).toHaveAttribute('aria-labelledby', 'settings-games-advanced')
    expect(panel).not.toHaveAttribute('hidden')
    expect(document.getElementById('settings-games-advanced')).toBe(tab)
  })
})

describe('GamesSettings App tab draft persistence', () => {
  it('keeps a dirty draft when switching tabs and does not ask for confirmation', async () => {
    const { showDialogModal } = renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'win32',
      initialTab: 'app'
    })
    await waitFor(() => expect(tabLabels()).toEqual(['App', 'Advanced']))

    const title = screen.getByRole('textbox', { name: 'Game/App Title' })
    fireEvent.input(title, { target: { value: 'Dirty title' } })
    expect(await screen.findByText('Unsaved changes')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Advanced' }))
    expect(showDialogModal).not.toHaveBeenCalled()
    const appPanel = document.getElementById('settings-gamespanel-app')
    expect(appPanel).toHaveAttribute('hidden')
    expect(
      document
        .querySelector('#settings-gamespanel-app input#sideload-title')
        ?.closest('[hidden]')
    ).not.toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'App' }))
    expect(appPanel).not.toHaveAttribute('hidden')
    expect(screen.getByRole('textbox', { name: 'Game/App Title' })).toHaveValue(
      'Dirty title'
    )
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })
})
