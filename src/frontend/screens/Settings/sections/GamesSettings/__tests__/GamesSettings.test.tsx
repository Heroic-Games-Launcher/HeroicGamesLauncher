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
const mockScrollIntoView = jest.fn()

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
jest.mock('frontend/screens/Settings/sections/FooterInfo', () => {
  function FooterInfoStub() {
    return <div data-testid="footer-info" />
  }
  return FooterInfoStub
})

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

const makeStoreGame = (overrides: Partial<GameInfo> = {}): GameInfo => ({
  app_name: 'gog-1',
  runner: 'gog',
  title: 'Store game',
  art_square: 'https://example.com/store-square.png',
  art_cover: 'https://example.com/store-cover.png',
  install: {
    executable: 'C:\\GOG\\game.exe',
    platform: 'Windows',
    install_path: 'C:\\GOG'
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
    isLinuxNative: gameInfo?.install?.platform === 'linux'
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
            onEditDirtyChange={onDirtyChange}
            onEditTitleSaved={onTitleSaved}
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
  mockScrollIntoView.mockReset()
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: mockScrollIntoView
  })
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
      setSetting: jest.fn(),
      setGameMetadataOverride: jest.fn(),
      openDialog: jest.fn().mockResolvedValue(''),
      logError: jest.fn()
    }
  })
})

describe('GamesSettings unified Edit tab', () => {
  it('opens a sideloaded executable on the Edit tab without any wizard', async () => {
    renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'linux',
      initialTab: 'edit'
    })

    const editTab = screen.getByRole('tab', { name: 'Edit' })
    expect(editTab).toHaveAttribute('id', 'settings-games-edit')
    expect(editTab).toHaveAttribute('aria-selected', 'true')
    expect(editTab).toHaveAttribute('aria-controls', 'settings-gamespanel-edit')
    expect(tabLabels()).toEqual([
      'Wine',
      'Other',
      'Advanced',
      'Gamescope',
      'Edit',
      'Legacy'
    ])
    expect(screen.queryByRole('tab', { name: 'App' })).toBeNull()
    await waitFor(() =>
      expect(mockScrollIntoView).toHaveBeenCalledWith({
        inline: 'nearest',
        block: 'nearest'
      })
    )

    const panel = document.getElementById('settings-gamespanel-edit')
    expect(panel).toHaveAttribute('role', 'tabpanel')
    expect(panel).toHaveAttribute('aria-labelledby', 'settings-games-edit')
    expect(panel).not.toHaveAttribute('hidden')
    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Launch' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Artwork' })).toBeInTheDocument()
    expect(screen.queryByText(/Are you adding a game/i)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Next|Finish|Back/ })
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('footer-info')).toBeNull()
  })

  it('shows only the Edit content without a tablist for Browser sideloads', () => {
    renderSettings({
      gameInfo: makeSideloadGame({
        app_name: 'sideload-browser',
        title: 'My web app',
        install: { executable: '', platform: 'Browser' },
        browserUrl: 'https://example.com'
      }),
      platform: 'linux',
      initialTab: 'edit'
    })

    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    expect(document.querySelector('[role="tabpanel"]')).toBeNull()
    const panel = document.querySelector<HTMLElement>('.gameEditPanel')
    expect(panel?.tagName).toBe('SECTION')
    expect(panel).toHaveAttribute('aria-label', 'Edit')
    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Browser URL' })).toHaveValue(
      'https://example.com'
    )
    expect(screen.queryByRole('textbox', { name: 'Executable' })).toBeNull()
    expect(screen.queryByText('Detected software')).toBeNull()
    expect(screen.queryByTestId('footer-info')).toBeNull()
  })

  it('shows only the Edit panel for a non-installed store game without a tablist', () => {
    renderSettings({
      gameInfo: makeStoreGame({ is_installed: false }),
      platform: 'linux',
      initialTab: 'edit'
    })

    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    expect(document.querySelector('[role="tabpanel"]')).toBeNull()
    const panel = document.querySelector<HTMLElement>('.gameEditPanel')
    expect(panel).toHaveAttribute('aria-label', 'Edit')
    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Artwork' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Launch' })).toBeNull()
    expect(
      screen.queryByRole('textbox', { name: 'Executable override' })
    ).toBeNull()
    expect(screen.queryByText('Wine')).toBeNull()
  })

  it('has an Edit tab for store games but not for game defaults', () => {
    const { unmount } = renderSettings({
      gameInfo: makeStoreGame(),
      platform: 'linux',
      initialTab: 'advanced'
    })

    expect(screen.queryByRole('tab', { name: 'App' })).toBeNull()
    expect(screen.getByRole('tab', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByTestId('footer-info')).toBeInTheDocument()
    unmount()

    renderSettings({
      platform: 'linux',
      isDefault: true,
      initialTab: 'advanced'
    })

    expect(screen.queryByRole('tab', { name: 'App' })).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Edit' })).toBeNull()
    expect(screen.queryByText('Details')).toBeNull()
  })

  it('shows FooterInfo on the other installed tabs but hides it on Edit', async () => {
    renderSettings({
      gameInfo: makeStoreGame(),
      platform: 'linux',
      initialTab: 'edit'
    })
    await waitFor(() => expect(tabLabels()).toContain('Advanced'))
    expect(screen.queryByTestId('footer-info')).toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'Advanced' }))
    expect(screen.getByTestId('footer-info')).toBeInTheDocument()
    expect(screen.queryByText('Select an alternative EXE to run')).toBeNull()
  })
})

describe('GamesSettings tab order per platform', () => {
  it('orders Linux sideload tabs and keeps Edit before Legacy', async () => {
    const { unmount } = renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'linux',
      isNative: false,
      initialTab: 'edit'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual([
        'Wine',
        'Other',
        'Advanced',
        'Gamescope',
        'Edit',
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
      initialTab: 'edit'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual(['Other', 'Advanced', 'Gamescope', 'Edit'])
    )
    expect(screen.queryByRole('tab', { name: 'Wine' })).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Legacy' })).toBeNull()
  })

  it('orders Windows host and macOS tabs with Edit at the end without Legacy', async () => {
    const { unmount } = renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'win32',
      initialTab: 'edit'
    })
    await waitFor(() => expect(tabLabels()).toEqual(['Advanced', 'Edit']))
    unmount()

    const mac = renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'darwin',
      isNative: false,
      initialTab: 'edit'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual(['Wine', 'Other', 'Advanced', 'Edit'])
    )
    mac.unmount()

    renderSettings({
      gameInfo: makeSideloadGame({
        install: { executable: '/Applications/Game.app', platform: 'Mac' }
      }),
      platform: 'darwin',
      isNative: true,
      initialTab: 'edit'
    })
    await waitFor(() => expect(tabLabels()).toEqual(['Advanced', 'Edit']))
  })

  it('orders installed store games with Cloud saves and Edit before Legacy or last', async () => {
    const linux = renderSettings({
      gameInfo: makeStoreGame(),
      platform: 'linux',
      isNative: false,
      initialTab: 'edit'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual([
        'Wine',
        'Other',
        'Advanced',
        'Cloud saves sync',
        'Gamescope',
        'Edit',
        'Legacy'
      ])
    )
    linux.unmount()

    const win = renderSettings({
      gameInfo: makeStoreGame(),
      platform: 'win32',
      initialTab: 'advanced'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual(['Advanced', 'Cloud saves sync', 'Edit'])
    )
    win.unmount()

    renderSettings({
      gameInfo: makeStoreGame(),
      platform: 'darwin',
      isNative: false,
      initialTab: 'advanced'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual([
        'Wine',
        'Other',
        'Advanced',
        'Cloud saves sync',
        'Edit'
      ])
    )
  })

  it('shows Launch only for installed non-Steam store games in Edit', async () => {
    const gog = renderSettings({
      gameInfo: makeStoreGame(),
      platform: 'win32',
      initialTab: 'edit'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual(['Advanced', 'Cloud saves sync', 'Edit'])
    )
    expect(screen.getByRole('heading', { name: 'Launch' })).toBeInTheDocument()
    expect(
      screen.getByRole('textbox', { name: 'Executable override' })
    ).toBeInTheDocument()
    gog.unmount()

    renderSettings({
      gameInfo: makeStoreGame({ app_name: 'steam-1', runner: 'steam' }),
      platform: 'win32',
      initialTab: 'edit'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual(['Advanced', 'Cloud saves sync', 'Edit'])
    )
    expect(screen.queryByRole('heading', { name: 'Launch' })).toBeNull()
    expect(
      screen.queryByRole('textbox', { name: 'Executable override' })
    ).toBeNull()
  })
})

describe('GamesSettings single-tab fallback and stored tab values', () => {
  it('keeps the tablist and labelled Advanced panel with Edit appended', async () => {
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

    await waitFor(() => expect(tabLabels()).toEqual(['Advanced', 'Edit']))
    expect(screen.getByRole('tablist')).toBeInTheDocument()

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

  it('keeps the tablist for single-tab game defaults without an Edit tab', async () => {
    renderSettings({
      platform: 'win32',
      isDefault: true,
      initialTab: 'advanced'
    })
    await waitFor(() => expect(tabLabels()).toEqual(['Advanced']))
    expect(screen.getByRole('tablist')).toBeInTheDocument()
    const tab = screen.getByRole('tab', { name: 'Advanced' })
    expect(tab).toHaveAttribute('id', 'settings-games-advanced')
    const panel = document.getElementById('settings-gamespanel-advanced')
    expect(panel).toHaveAttribute('aria-labelledby', 'settings-games-advanced')
    expect(document.getElementById('settings-games-advanced')).toBe(tab)
  })

  it('normalizes a legacy stored app tab to Edit', async () => {
    localStorage.setItem('sideload-1-setting_tab', 'app')
    renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'win32'
    })

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Edit' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    )
    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument()
  })

  it('accepts a stored edit tab and falls back to the first tab for invalid values', async () => {
    localStorage.setItem('sideload-1-setting_tab', 'edit')
    const edit = renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'win32'
    })
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Edit' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    )
    edit.unmount()

    localStorage.setItem('sideload-1-setting_tab', 'not-a-tab')
    renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'win32'
    })
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Advanced' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    )
  })
})

describe('GamesSettings Edit tab draft persistence', () => {
  it('keeps a dirty draft when switching tabs and does not ask for confirmation', async () => {
    const { showDialogModal } = renderSettings({
      gameInfo: makeSideloadGame(),
      platform: 'win32',
      initialTab: 'edit'
    })
    await waitFor(() => expect(tabLabels()).toEqual(['Advanced', 'Edit']))

    const title = screen.getByRole('textbox', { name: 'Game/App Title' })
    fireEvent.input(title, { target: { value: 'Dirty title' } })
    expect(await screen.findByText('Unsaved changes')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Advanced' }))
    expect(showDialogModal).not.toHaveBeenCalled()
    const editPanel = document.getElementById('settings-gamespanel-edit')
    expect(editPanel).toHaveAttribute('hidden')
    expect(
      document
        .querySelector('#settings-gamespanel-edit input#sideload-title')
        ?.closest('[hidden]')
    ).not.toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'Edit' }))
    expect(editPanel).not.toHaveAttribute('hidden')
    expect(screen.getByRole('textbox', { name: 'Game/App Title' })).toHaveValue(
      'Dirty title'
    )
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })

  it('keeps a dirty store draft when switching tabs', async () => {
    renderSettings({
      gameInfo: makeStoreGame(),
      platform: 'win32',
      initialTab: 'edit'
    })
    await waitFor(() =>
      expect(tabLabels()).toEqual(['Advanced', 'Cloud saves sync', 'Edit'])
    )

    const title = screen.getByRole('textbox', { name: 'Game/App Title' })
    fireEvent.input(title, { target: { value: 'Dirty store title' } })
    expect(await screen.findByText('Unsaved changes')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Advanced' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Edit' }))
    expect(screen.getByRole('textbox', { name: 'Game/App Title' })).toHaveValue(
      'Dirty store title'
    )
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })
})
