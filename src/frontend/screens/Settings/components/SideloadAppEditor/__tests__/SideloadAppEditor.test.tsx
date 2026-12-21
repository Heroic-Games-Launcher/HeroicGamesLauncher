/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import axios from 'axios'
import { GameInfo, WineInstallation } from 'common/types'
import type { ContextType, SettingsContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from 'frontend/screens/Settings/SettingsContext'
import SideloadAppEditor from '..'
import fallbackImage from 'frontend/assets/heroic_card.jpg'

const mockNavigate = jest.fn()
const mockCloseSettingsModal = jest.fn()

jest.mock('react-i18next', () => {
  const t = (
    key: string,
    fallback?: string,
    options?: Record<string, unknown>
  ) => {
    let text = typeof fallback === 'string' ? fallback : key
    if (options && typeof options === 'object') {
      for (const [name, value] of Object.entries(options)) {
        text = text.replace(`{{${name}}}`, String(value))
      }
    }
    return text
  }
  return { useTranslation: () => ({ t }) }
})

jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate
}))

jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn().mockResolvedValue({ status: 200, data: '' }) }
}))

jest.mock('frontend/helpers', () => ({
  removeSpecialcharacters: (value: string) =>
    value.replace(/[:|/|*|?|<|>|\\|&|{|}|%|$|@|`|!|™|+|'|"|®]/gi, '')
}))

jest.mock('frontend/state/GlobalStateV2', () => ({
  __esModule: true,
  default: {
    keys: () => ({ closeSettingsModal: mockCloseSettingsModal })
  }
}))

const defaultWineVersion: WineInstallation = {
  bin: '/usr/bin/wine',
  name: 'Wine Default',
  type: 'wine'
}

const protonVersion: WineInstallation = {
  bin: '/usr/bin/proton',
  name: 'GE-Proton',
  type: 'proton'
}

const makeGameInfo = (overrides: Partial<GameInfo> = {}): GameInfo => ({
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

const makeBrowserGame = (overrides: Partial<GameInfo> = {}): GameInfo =>
  makeGameInfo({
    app_name: 'sideload-browser',
    title: 'My web app',
    install: { executable: '', platform: 'Browser' },
    browserUrl: 'https://old.example.com',
    customUserAgent: 'Old Agent',
    launchFullScreen: false,
    canRunOffline: false,
    ...overrides
  })

type RenderOptions = {
  gameInfo: GameInfo
  platform?: NodeJS.Platform
  config?: Partial<Record<'targetExe' | 'winePrefix' | 'wineVersion', unknown>>
  hasSgdbKey?: boolean
  onDirtyChange?: (dirty: boolean) => void
  onTitleSaved?: (title: string) => void
}

function renderEditor({
  gameInfo,
  platform = 'win32',
  config = {},
  hasSgdbKey = true,
  onDirtyChange,
  onTitleSaved
}: RenderOptions) {
  window.platform = platform
  ;(window.api.steamgriddb.hasApiKey as jest.Mock).mockResolvedValue(hasSgdbKey)

  const refreshLibrary = jest.fn().mockResolvedValue(undefined)
  const showDialogModal = jest.fn()
  const setSetting = jest.fn()
  const configValues = config as Record<string, unknown>
  const getSetting = ((key: string, fallback: unknown): unknown => {
    if (key in configValues) return configValues[key]
    if (key === 'wineVersion') return defaultWineVersion
    if (key === 'winePrefix') return ''
    if (key === 'targetExe') return ''
    return fallback
  }) as SettingsContextType['getSetting']

  const settingsContext = {
    getSetting,
    setSetting,
    config: {},
    appName: gameInfo.app_name,
    runner: 'sideload',
    gameInfo,
    isDefault: false,
    isMacNative: false,
    isLinuxNative: gameInfo.install.platform === 'linux'
  } as SettingsContextType

  const context = {
    platform,
    isRTL: false,
    refreshLibrary,
    showDialogModal
  } as unknown as ContextType

  const view = render(
    <ContextProvider.Provider value={context}>
      <SettingsContext.Provider value={settingsContext}>
        <SideloadAppEditor
          onDirtyChange={onDirtyChange}
          onTitleSaved={onTitleSaved}
        />
      </SettingsContext.Provider>
    </ContextProvider.Provider>
  )

  return {
    ...view,
    refreshLibrary,
    showDialogModal,
    setSetting,
    addNewApp: window.api.addNewApp as jest.Mock,
    openDialog: window.api.openDialog as jest.Mock,
    getProtonShortcuts: window.api.getProtonShortcuts as jest.Mock
  }
}

const getInput = (label: string): HTMLInputElement =>
  screen.getByRole('textbox', { name: label })

const changeInput = (label: string, value: string) => {
  const input = getInput(label)
  fireEvent.input(input, { target: { value } })
  return input
}

beforeEach(() => {
  mockNavigate.mockReset()
  mockCloseSettingsModal.mockReset()
  ;(axios.get as jest.Mock).mockReset()
  ;(axios.get as jest.Mock).mockResolvedValue({ status: 200, data: '' })

  Object.defineProperty(window, 'platform', {
    configurable: true,
    writable: true,
    value: 'win32'
  })
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      steamgriddb: {
        hasApiKey: jest.fn().mockResolvedValue(true),
        searchGame: jest.fn().mockResolvedValue([]),
        getGrids: jest.fn().mockResolvedValue([]),
        getHeroes: jest.fn().mockResolvedValue([])
      },
      addNewApp: jest.fn(),
      openDialog: jest.fn().mockResolvedValue(''),
      getProtonShortcuts: jest.fn().mockResolvedValue([]),
      logError: jest.fn(),
      setSetting: jest.fn()
    }
  })
})

describe('SideloadAppEditor fields', () => {
  it('loads the app details, read-only platform, executable and artwork', () => {
    renderEditor({ gameInfo: makeGameInfo() })

    expect(
      screen.getByRole('heading', { name: 'App details' })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Launch' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Artwork' })).toBeInTheDocument()
    expect(getInput('Game/App Title')).toHaveValue('Sideloaded game')
    expect(getInput('Game/App Title')).toHaveAttribute('maxlength', '40')
    expect(screen.getByText('Windows')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Windows' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(getInput('Executable')).toHaveValue('C:\\Games\\game.exe')
    expect(getInput('Square art')).toHaveValue('https://example.com/square.png')
    expect(getInput('Cover/Hero art')).toHaveValue(
      'https://example.com/hero.png'
    )
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Discard changes' })
    ).toBeDisabled()
    expect(
      document.querySelector('.sideloadAppEditor__status')
    ).toBeEmptyDOMElement()
  })

  it('strips special characters from the title', () => {
    renderEditor({ gameInfo: makeGameInfo() })

    changeInput('Game/App Title', 'A:B?C*D/E')

    expect(getInput('Game/App Title')).toHaveValue('ABCDE')
  })

  it('becomes dirty on change and discards back to the baseline', async () => {
    const onDirtyChange = jest.fn()
    renderEditor({ gameInfo: makeGameInfo(), onDirtyChange })

    const title = changeInput('Game/App Title', 'Renamed')
    await waitFor(() =>
      expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    )
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
    expect(
      screen.getByRole('button', { name: 'Discard changes' })
    ).toBeEnabled()
    expect(onDirtyChange).toHaveBeenLastCalledWith(true)
    expect(title).toHaveValue('Renamed')

    changeInput('Square art', 'https://example.com/other.png')
    expect(getInput('Square art')).toHaveValue('https://example.com/other.png')

    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))

    expect(getInput('Game/App Title')).toHaveValue('Sideloaded game')
    expect(getInput('Square art')).toHaveValue('https://example.com/square.png')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Discard changes' })
    ).toBeDisabled()
    expect(screen.queryByText('Unsaved changes')).toBeNull()
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
  })
})

describe('SideloadAppEditor validation', () => {
  it('shows a title error and blocks save while the title is empty', async () => {
    renderEditor({ gameInfo: makeGameInfo() })

    changeInput('Game/App Title', '   ')

    const input = getInput('Game/App Title')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a title')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'sideload-title-error')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()

    changeInput('Game/App Title', 'Valid title')
    expect(screen.queryByText('Enter a title')).toBeNull()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
    )
  })

  it('requires an executable when there is no launchUrl', () => {
    renderEditor({
      gameInfo: makeGameInfo({
        install: {
          executable: '',
          platform: 'Windows',
          install_path: 'C:\\Games'
        }
      })
    })

    const input = getInput('Executable')
    expect(screen.getByRole('alert')).toHaveTextContent('Select an executable')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'sideload-exe-error')

    changeInput('Game/App Title', 'Renamed')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()

    fireEvent.input(input, { target: { value: 'C:\\Games\\other.exe' } })
    fireEvent.blur(input)

    expect(screen.queryByText('Select an executable')).toBeNull()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })

  it('allows saving a launchUrl entry without an executable', () => {
    const gameInfo = makeGameInfo({
      title: 'Scanned game',
      launchUrl: 'uplay://launch/123',
      install: {
        executable: '',
        platform: 'Windows',
        install_path: 'C:\\Games'
      }
    })
    const { addNewApp } = renderEditor({ gameInfo })

    expect(
      screen.getByText(/This entry launches through its store link/)
    ).toBeInTheDocument()
    expect(screen.queryByText('Select an executable')).toBeNull()

    changeInput('Game/App Title', 'Renamed scanned game')
    const save = screen.getByRole('button', { name: 'Save changes' })
    expect(save).toBeEnabled()
    fireEvent.click(save)

    expect(addNewApp).toHaveBeenCalledTimes(1)
    const payload = addNewApp.mock.calls[0][0] as GameInfo
    expect(payload.launchUrl).toBe('uplay://launch/123')
    expect(payload.install.executable).toBe('')
  })

  it('validates and normalizes the Browser URL', async () => {
    renderEditor({
      gameInfo: makeBrowserGame({ browserUrl: '' })
    })

    const urlInput = getInput('Browser URL')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid URL')
    expect(urlInput).toHaveAttribute('aria-invalid', 'true')
    expect(urlInput).toHaveAttribute(
      'aria-describedby',
      'sideload-game-url-error'
    )
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()

    changeInput('Browser URL', 'not a valid url')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid URL')

    changeInput('Browser URL', 'example.com')
    expect(screen.queryByText('Enter a valid URL')).toBeNull()
    fireEvent.blur(urlInput)
    await waitFor(() => expect(urlInput).toHaveValue('https://example.com'))
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })
})

describe('SideloadAppEditor Browser launch settings', () => {
  it('shows Browser fields instead of the executable and shortcuts', () => {
    const { getProtonShortcuts } = renderEditor({
      gameInfo: makeBrowserGame(),
      platform: 'linux'
    })

    expect(screen.getByText('Browser')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Executable' })).toBeNull()
    expect(screen.queryByText('Detected software')).toBeNull()
    expect(getProtonShortcuts).not.toHaveBeenCalled()
    expect(getInput('Browser URL')).toHaveValue('https://old.example.com')
    expect(getInput('Custom User Agent')).toHaveValue('Old Agent')
    expect(
      screen.getByRole('checkbox', {
        name: 'Launch Fullscreen (F11 to exit)'
      })
    ).not.toBeChecked()
  })

  it('normalizes the URL on blur and saves URL, user agent and fullscreen', async () => {
    const gameInfo = makeBrowserGame()
    const { addNewApp, refreshLibrary } = renderEditor({ gameInfo })

    const urlInput = changeInput('Browser URL', 'example.com')
    fireEvent.blur(urlInput)
    await waitFor(() =>
      expect(getInput('Browser URL')).toHaveValue('https://example.com')
    )
    changeInput('Custom User Agent', 'New Agent')
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Launch Fullscreen (F11 to exit)'
      })
    )

    const save = screen.getByRole('button', { name: 'Save changes' })
    expect(save).toBeEnabled()
    fireEvent.click(save)

    expect(addNewApp).toHaveBeenCalledTimes(1)
    const payload = addNewApp.mock.calls[0][0] as GameInfo
    expect(payload.browserUrl).toBe('https://example.com')
    expect(payload.customUserAgent).toBe('New Agent')
    expect(payload.launchFullScreen).toBe(true)
    expect(payload.install).toEqual(gameInfo.install)
    expect(refreshLibrary).toHaveBeenCalledWith({
      library: 'sideload',
      runInBackground: true,
      checkForUpdates: false
    })
  })

  it('keeps an http URL and preserves the port', async () => {
    renderEditor({ gameInfo: makeBrowserGame() })

    const urlInput = changeInput('Browser URL', 'http://localhost:8080')
    fireEvent.blur(urlInput)
    await waitFor(() =>
      expect(getInput('Browser URL')).toHaveValue('http://localhost:8080')
    )
    expect(screen.queryByText('Enter a valid URL')).toBeNull()
  })
})

describe('SideloadAppEditor save', () => {
  it('merges only the edited fields, clears targetExe, refreshes and stays open', async () => {
    const gameInfo = makeGameInfo({
      presetId: 'preset-1',
      sourcePresetId: 'source-1',
      storeGameId: 'store-1',
      launchUrl: 'store://launch',
      description: 'A description',
      folder_name: 'C:\\Games\\Folder',
      store_url: 'https://store.example.com/game',
      overrides: { title: 'Override' },
      canRunOffline: true,
      browserUrl: '',
      customUserAgent: '',
      launchFullScreen: false,
      install: {
        executable: 'C:\\Games\\game.exe',
        platform: 'Windows',
        install_path: 'C:\\Games\\Install'
      }
    })
    const onTitleSaved = jest.fn()
    const { addNewApp, refreshLibrary, setSetting, showDialogModal } =
      renderEditor({
        gameInfo,
        config: { targetExe: 'C:\\old\\target.exe' },
        onTitleSaved
      })

    changeInput('Game/App Title', '  New title  ')
    const exeInput = getInput('Executable')
    fireEvent.input(exeInput, { target: { value: 'C:\\New\\game2.exe' } })
    fireEvent.blur(exeInput)

    const save = screen.getByRole('button', { name: 'Save changes' })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    fireEvent.click(save)

    expect(addNewApp).toHaveBeenCalledTimes(1)
    const payload = addNewApp.mock.calls[0][0] as GameInfo
    expect(payload.app_name).toBe('sideload-1')
    expect(payload.title).toBe('New title')
    expect(payload.install.executable).toBe('C:\\New\\game2.exe')
    expect(payload.install.platform).toBe('Windows')
    expect(payload.install.install_path).toBe('C:\\Games\\Install')
    expect(payload.art_square).toBe('https://example.com/square.png')
    expect(payload.art_cover).toBe('https://example.com/hero.png')
    expect(payload.presetId).toBe('preset-1')
    expect(payload.sourcePresetId).toBe('source-1')
    expect(payload.storeGameId).toBe('store-1')
    expect(payload.launchUrl).toBe('store://launch')
    expect(payload.description).toBe('A description')
    expect(payload.folder_name).toBe('C:\\Games\\Folder')
    expect(payload.store_url).toBe('https://store.example.com/game')
    expect(payload.overrides).toEqual({ title: 'Override' })
    expect(payload.canRunOffline).toBe(true)

    expect(setSetting).toHaveBeenCalledWith('targetExe', '')
    expect(onTitleSaved).toHaveBeenCalledWith('New title')
    expect(refreshLibrary).toHaveBeenCalledWith({
      library: 'sideload',
      runInBackground: true,
      checkForUpdates: false
    })
    expect(showDialogModal).not.toHaveBeenCalled()
    expect(mockCloseSettingsModal).not.toHaveBeenCalled()

    expect(screen.getByText('Changes saved')).toBeInTheDocument()
    expect(getInput('Game/App Title')).toHaveValue('New title')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Discard changes' })
    ).toBeDisabled()
    await waitFor(() =>
      expect(document.activeElement?.id).toBe('sideload-title')
    )

    changeInput('Game/App Title', 'Another title')
    await waitFor(() =>
      expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    )
    expect(screen.queryByText('Changes saved')).toBeNull()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })

  it('saves the fallback artwork when both art fields are empty', () => {
    const { addNewApp } = renderEditor({
      gameInfo: makeGameInfo({ art_square: '', art_cover: '' })
    })

    changeInput('Game/App Title', 'No art')
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    const payload = addNewApp.mock.calls[0][0] as GameInfo
    expect(payload.art_square).toBe(fallbackImage)
    expect(payload.art_cover).toBe(fallbackImage)
  })

  it('does not clear targetExe when there is no override', () => {
    const { setSetting } = renderEditor({ gameInfo: makeGameInfo() })

    changeInput('Game/App Title', 'No target exe')
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(setSetting).not.toHaveBeenCalled()
  })
})

describe('SideloadAppEditor artwork', () => {
  it('does not fetch artwork automatically and uses an accessible warning link', () => {
    renderEditor({ gameInfo: makeGameInfo(), hasSgdbKey: false })

    expect(
      (axios as unknown as { get: { mock: { calls: unknown[] } } }).get.mock
        .calls
    ).toHaveLength(0)
    expect(
      screen.getByText(/To search SteamGridDB for cover art/)
    ).toBeInTheDocument()
    const advanced = screen.getByRole('button', {
      name: 'Settings → Advanced'
    })
    expect(advanced.tagName).toBe('BUTTON')
    expect(screen.queryByRole('button', { name: 'Square art' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cover/Hero art' })).toBeNull()

    fireEvent.click(advanced)

    expect(mockCloseSettingsModal).toHaveBeenCalledTimes(1)
    expect(mockNavigate).toHaveBeenCalledWith('/settings/advanced')
  })

  it('guards the Settings link with the unsaved changes dialog', () => {
    const { showDialogModal } = renderEditor({
      gameInfo: makeGameInfo(),
      hasSgdbKey: false
    })

    changeInput('Game/App Title', 'Dirty title')
    fireEvent.click(screen.getByRole('button', { name: 'Settings → Advanced' }))

    expect(showDialogModal).toHaveBeenCalledTimes(1)
    const options = showDialogModal.mock.calls[0][0]
    expect(options.title).toBe('Discard unsaved changes?')
    expect(options.message).toBe(
      'Your changes to Sideloaded game have not been saved.'
    )
    expect(
      options.buttons.map((button: { text: string }) => button.text)
    ).toEqual(['Keep editing', 'Discard changes'])
    expect(options.buttons[0].variant).toBe('primary')
    expect(mockCloseSettingsModal).not.toHaveBeenCalled()
    expect(mockNavigate).not.toHaveBeenCalled()

    options.buttons[1].onClick()
    expect(mockCloseSettingsModal).toHaveBeenCalledTimes(1)
    expect(mockNavigate).toHaveBeenCalledWith('/settings/advanced')
  })

  it('opens the SGDB picker from the preview, selects an image and restores focus', async () => {
    let resolveSearch: (value: unknown[]) => void = () => undefined
    const searchResults = new Promise<unknown[]>((resolve) => {
      resolveSearch = resolve
    })
    ;(window.api.steamgriddb.searchGame as jest.Mock).mockReturnValue(
      searchResults
    )
    ;(window.api.steamgriddb.getGrids as jest.Mock).mockResolvedValue([
      { id: 10, url: 'https://example.com/picked.png', thumb: 'thumb' }
    ])
    renderEditor({ gameInfo: makeGameInfo(), hasSgdbKey: true })

    const squarePreview = await screen.findByRole('button', {
      name: 'Square art'
    })
    fireEvent.click(squarePreview)

    const searchInput = await screen.findByRole('textbox', {
      name: 'Search game'
    })
    await waitFor(() => expect(searchInput).toHaveFocus())
    expect(
      screen.getByRole('heading', { name: 'SteamGridDB covers' })
    ).toBeInTheDocument()

    await act(async () => {
      resolveSearch([{ id: 1, name: 'Sideloaded game' }])
    })

    const grid = await waitFor(() => {
      const item = document.querySelector<HTMLElement>(
        '.SteamGridDBPicker__grid-item'
      )
      expect(item).toBeTruthy()
      return item as HTMLElement
    })
    fireEvent.click(grid)

    await waitFor(() =>
      expect(getInput('Square art')).toHaveValue(
        'https://example.com/picked.png'
      )
    )
    expect(screen.queryByText('SteamGridDB covers')).toBeNull()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Square art' })).toHaveFocus()
    )
  })

  it('closes the picker with Escape without closing the modal', async () => {
    renderEditor({ gameInfo: makeGameInfo(), hasSgdbKey: true })

    const heroPreview = await screen.findByRole('button', {
      name: 'Cover/Hero art'
    })
    fireEvent.click(heroPreview)
    const searchInput = await screen.findByRole('textbox', {
      name: 'Search game'
    })

    fireEvent.keyDown(searchInput, { key: 'Escape' })

    await waitFor(() =>
      expect(screen.queryByText('SteamGridDB covers')).toBeNull()
    )
    expect(mockCloseSettingsModal).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Cover/Hero art' })
      ).toHaveFocus()
    )
  })

  it('converts a local image file to a file:// URL', async () => {
    const { openDialog } = renderEditor({
      gameInfo: makeGameInfo(),
      hasSgdbKey: false
    })
    openDialog.mockResolvedValue('/home/user/cover #1.png')

    const coverInput = getInput('Cover/Hero art')
    const iconButton = coverInput
      .closest('.textInputFieldWrapper')
      ?.querySelector('button')
    expect(iconButton).toBeTruthy()
    fireEvent.click(iconButton as HTMLButtonElement)

    await waitFor(() =>
      expect(getInput('Cover/Hero art')).toHaveValue(
        'file:///home/user/cover%20%231.png'
      )
    )
    expect(openDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        properties: ['openFile'],
        filters: expect.arrayContaining([
          expect.objectContaining({
            name: 'Images',
            extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']
          })
        ])
      })
    )
  })
})

describe('SideloadAppEditor executable and detected software', () => {
  it('uses the platform file filters and default path for the executable dialog', () => {
    const { openDialog } = renderEditor({
      gameInfo: makeGameInfo({
        install: {
          executable: '',
          platform: 'linux',
          install_path: '/home/user/Games'
        }
      }),
      platform: 'linux'
    })

    const exeInput = getInput('Executable')
    const iconButton = exeInput
      .closest('.textInputFieldWrapper')
      ?.querySelector('button')
    fireEvent.click(iconButton as HTMLButtonElement)

    expect(openDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: '/home/user/Games',
        filters: [
          { name: 'AppImages', extensions: ['AppImage'] },
          { name: 'Other Binaries', extensions: ['sh', 'py', 'bin'] },
          { name: 'All', extensions: ['*'] }
        ]
      })
    )
  })

  it('loads Proton shortcuts, waits before showing the empty state and selects a tile', async () => {
    let resolveShortcuts: (value: unknown[]) => void = () => undefined
    const pendingShortcuts = new Promise<unknown[]>((resolve) => {
      resolveShortcuts = resolve
    })
    const getProtonShortcuts = window.api.getProtonShortcuts as jest.Mock
    getProtonShortcuts.mockReturnValue(pendingShortcuts)
    const { getProtonShortcuts: getProtonShortcutsMock } = renderEditor({
      gameInfo: makeGameInfo({
        install: {
          executable: '',
          platform: 'Windows',
          install_path: 'C:\\Games'
        }
      }),
      platform: 'linux',
      config: { wineVersion: protonVersion, winePrefix: '/home/user/prefix' }
    })

    expect(getProtonShortcutsMock).toHaveBeenCalledWith('/home/user/prefix')
    expect(screen.queryByText('No shortcuts found')).toBeNull()

    resolveShortcuts([
      { name: 'Hearthstone', executable: '/prefix/Hearthstone.exe' }
    ])

    const tile = await screen.findByRole('button', { name: 'Hearthstone' })
    fireEvent.click(tile)

    expect(getInput('Executable')).toHaveValue('/prefix/Hearthstone.exe')
    expect(screen.queryByText('No shortcuts found')).toBeNull()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })

  it('shows the empty state only after loading when there is no executable', async () => {
    let resolveShortcuts: (value: unknown[]) => void = () => undefined
    const pendingShortcuts = new Promise<unknown[]>((resolve) => {
      resolveShortcuts = resolve
    })
    const getProtonShortcuts = window.api.getProtonShortcuts as jest.Mock
    getProtonShortcuts.mockReturnValue(pendingShortcuts)
    renderEditor({
      gameInfo: makeGameInfo({
        install: {
          executable: '',
          platform: 'Windows',
          install_path: 'C:\\Games'
        }
      }),
      platform: 'linux',
      config: { wineVersion: protonVersion, winePrefix: '/home/user/prefix' }
    })

    expect(screen.queryByText('No shortcuts found')).toBeNull()
    resolveShortcuts([])

    expect(await screen.findByText('No shortcuts found')).toBeInTheDocument()
  })

  it('hides the empty state when an executable is already set', async () => {
    const getProtonShortcuts = window.api.getProtonShortcuts as jest.Mock
    getProtonShortcuts.mockResolvedValue([])
    renderEditor({
      gameInfo: makeGameInfo(),
      platform: 'linux',
      config: { wineVersion: protonVersion, winePrefix: '/home/user/prefix' }
    })

    expect(
      await screen.findByRole('textbox', { name: 'Executable' })
    ).toHaveValue('C:\\Games\\game.exe')
    await waitFor(() => expect(getProtonShortcuts).toHaveBeenCalled())
    expect(screen.queryByText('No shortcuts found')).toBeNull()
  })

  it('does not query Proton shortcuts with a non-Proton Wine version', () => {
    const { getProtonShortcuts } = renderEditor({
      gameInfo: makeGameInfo(),
      platform: 'linux',
      config: { wineVersion: defaultWineVersion, winePrefix: '/prefix' }
    })

    expect(getProtonShortcuts).not.toHaveBeenCalled()
  })
})
