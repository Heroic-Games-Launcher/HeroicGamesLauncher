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
import GameEditTab from '..'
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
    runner: gameInfo.runner,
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
        <GameEditTab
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
    getProtonShortcuts: window.api.getProtonShortcuts as jest.Mock,
    setGameMetadataOverride: window.api.setGameMetadataOverride as jest.Mock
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
      setSetting: jest.fn(),
      setGameMetadataOverride: jest.fn()
    }
  })
})

describe('GameEditTab fields', () => {
  it('loads the app details, read-only platform, executable and artwork', () => {
    renderEditor({ gameInfo: makeGameInfo() })

    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument()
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
    expect(document.querySelector('.gameEditTab__status')).toBeEmptyDOMElement()
    expect(
      document.querySelector('.sideloadImages img.heroImage')
    ).toBeInTheDocument()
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

describe('GameEditTab validation', () => {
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

describe('GameEditTab Browser launch settings', () => {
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

describe('GameEditTab save', () => {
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

describe('GameEditTab artwork', () => {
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

describe('GameEditTab executable and detected software', () => {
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

const encodedImage = (url: string) => `imagecache://${encodeURIComponent(url)}`

const previewSrcs = () =>
  Array.from(
    document.querySelectorAll<HTMLImageElement>('.sideloadImages img')
  ).map((image) => image.getAttribute('src'))

describe('GameEditTab store fields', () => {
  it('loads overrides or canonical metadata and hides sideload-only fields', () => {
    const custom = makeStoreGame({
      overrides: {
        title: 'Override title',
        art_square: 'https://example.com/override-square.png',
        art_cover: 'https://example.com/override-cover.png'
      }
    })
    const { unmount } = renderEditor({ gameInfo: custom })

    expect(getInput('Game/App Title')).toHaveValue('Override title')
    expect(getInput('Square art')).toHaveValue(
      'https://example.com/override-square.png'
    )
    expect(getInput('Cover/Hero art')).toHaveValue(
      'https://example.com/override-cover.png'
    )
    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Launch' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Artwork' })).toBeInTheDocument()
    expect(screen.queryByText('Platform')).toBeNull()
    expect(screen.queryByText('Windows')).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Browser URL' })).toBeNull()
    expect(
      screen.queryByRole('textbox', { name: 'Custom User Agent' })
    ).toBeNull()
    expect(
      screen.queryByRole('checkbox', { name: /Launch Fullscreen/ })
    ).toBeNull()
    expect(screen.queryByText('Detected software')).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Executable' })).toBeNull()
    expect(
      screen.getByRole('textbox', { name: 'Executable override' })
    ).toHaveValue('')
    unmount()

    renderEditor({ gameInfo: makeStoreGame() })
    expect(getInput('Game/App Title')).toHaveValue('Store game')
    expect(getInput('Square art')).toHaveValue(
      'https://example.com/store-square.png'
    )
    expect(getInput('Cover/Hero art')).toHaveValue(
      'https://example.com/store-cover.png'
    )
  })

  it('keeps special characters in the store title without stripping', () => {
    renderEditor({ gameInfo: makeStoreGame() })

    changeInput('Game/App Title', "A:B?C*D/E&'")

    expect(getInput('Game/App Title')).toHaveValue("A:B?C*D/E&'")
  })

  it('shows the Executable override only for installed non-Steam stores', () => {
    for (const runner of [
      'legendary',
      'gog',
      'nile',
      'itchio',
      'humble-bundle',
      'zoom'
    ] as const) {
      const view = renderEditor({
        gameInfo: makeStoreGame({ runner })
      })
      expect(
        screen.getByRole('textbox', { name: 'Executable override' })
      ).toHaveAttribute('placeholder', "Use the game's default executable")
      expect(
        screen.getByText(
          "Optional. Run this executable instead of the game's default one."
        )
      ).toBeInTheDocument()
      expect(
        screen.getByRole('textbox', { name: 'Executable override' })
      ).toHaveAttribute('aria-describedby', 'edit-target-exe-hint')
      view.unmount()
    }

    const steam = renderEditor({
      gameInfo: makeStoreGame({ app_name: 'steam-1', runner: 'steam' })
    })
    expect(screen.queryByRole('heading', { name: 'Launch' })).toBeNull()
    expect(
      screen.queryByRole('textbox', { name: 'Executable override' })
    ).toBeNull()
    steam.unmount()

    renderEditor({
      gameInfo: makeStoreGame({ is_installed: false })
    })
    expect(screen.queryByRole('heading', { name: 'Launch' })).toBeNull()
    expect(
      screen.queryByRole('textbox', { name: 'Executable override' })
    ).toBeNull()
  })

  it('opens the executable picker from the install path without filters', () => {
    const { openDialog } = renderEditor({ gameInfo: makeStoreGame() })
    const input = getInput('Executable override')
    const iconButton = input
      .closest('.textInputFieldWrapper')
      ?.querySelector('button')
    fireEvent.click(iconButton as HTMLButtonElement)

    expect(openDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        properties: ['openFile'],
        title: 'Select EXE',
        defaultPath: 'C:\\GOG'
      })
    )
    const options = openDialog.mock.calls[0][0]
    expect(options.filters).toBeUndefined()
  })

  it('validates the store title and blocks Save while empty', () => {
    renderEditor({ gameInfo: makeStoreGame() })

    changeInput('Game/App Title', '   ')

    const input = getInput('Game/App Title')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a title')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'sideload-title-error')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()

    changeInput('Game/App Title', 'A: B?')
    expect(screen.queryByText('Enter a title')).toBeNull()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })
})

describe('GameEditTab store save', () => {
  it('saves metadata overrides without touching canonical fields or sideload APIs', async () => {
    const gameInfo = makeStoreGame()
    const onTitleSaved = jest.fn()
    const { setGameMetadataOverride, addNewApp, refreshLibrary, setSetting } =
      renderEditor({ gameInfo, onTitleSaved })

    changeInput('Game/App Title', 'Custom: Title & Co')
    changeInput('Square art', 'https://custom/square.png')
    changeInput('Cover/Hero art', 'https://custom/hero.png')

    const save = screen.getByRole('button', { name: 'Save changes' })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    fireEvent.click(save)

    expect(setGameMetadataOverride).toHaveBeenCalledTimes(1)
    expect(setGameMetadataOverride).toHaveBeenCalledWith({
      appName: 'gog-1',
      title: 'Custom: Title & Co',
      art_cover: 'https://custom/hero.png',
      art_square: 'https://custom/square.png'
    })
    expect(addNewApp).not.toHaveBeenCalled()
    expect(refreshLibrary).not.toHaveBeenCalled()
    expect(setSetting).not.toHaveBeenCalled()
    expect(gameInfo.title).toBe('Store game')
    expect(gameInfo.art_square).toBe('https://example.com/store-square.png')
    expect(gameInfo.art_cover).toBe('https://example.com/store-cover.png')
    expect(gameInfo.install.executable).toBe('C:\\GOG\\game.exe')
    expect(gameInfo.install.install_path).toBe('C:\\GOG')
    expect(onTitleSaved).toHaveBeenCalledWith('Custom: Title & Co')
    expect(screen.getByText('Changes saved')).toBeInTheDocument()
    expect(save).toBeDisabled()
    await waitFor(() =>
      expect(document.activeElement?.id).toBe('sideload-title')
    )
  })

  it('maps canonical values to empty strings and keeps other effective overrides', () => {
    const gameInfo = makeStoreGame({
      overrides: {
        art_cover: 'https://old/hero.png',
        art_square: 'https://old/square.png'
      }
    })
    const { setGameMetadataOverride } = renderEditor({ gameInfo })

    changeInput('Square art', 'https://new/square.png')
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(setGameMetadataOverride).toHaveBeenCalledWith({
      appName: 'gog-1',
      title: '',
      art_cover: 'https://old/hero.png',
      art_square: 'https://new/square.png'
    })
  })

  it('sends all empty fields when manually restoring every canonical value', () => {
    const gameInfo = makeStoreGame({
      overrides: {
        title: 'Old title',
        art_cover: 'https://old/hero.png',
        art_square: 'https://old/square.png'
      }
    })
    const { setGameMetadataOverride } = renderEditor({ gameInfo })

    changeInput('Game/App Title', gameInfo.title)
    changeInput('Square art', gameInfo.art_square || '')
    changeInput('Cover/Hero art', gameInfo.art_cover || '')
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(setGameMetadataOverride).toHaveBeenCalledTimes(1)
    expect(setGameMetadataOverride).toHaveBeenCalledWith({
      appName: 'gog-1',
      title: '',
      art_cover: '',
      art_square: ''
    })
  })

  it('saves only targetExe when metadata is unchanged', () => {
    const { setGameMetadataOverride, setSetting, addNewApp, refreshLibrary } =
      renderEditor({
        gameInfo: makeStoreGame(),
        config: { targetExe: '' }
      })

    const input = getInput('Executable override')
    fireEvent.input(input, { target: { value: '/opt/game.exe' } })
    fireEvent.blur(input)
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(setGameMetadataOverride).not.toHaveBeenCalled()
    expect(setSetting).toHaveBeenCalledTimes(1)
    expect(setSetting).toHaveBeenCalledWith('targetExe', '/opt/game.exe')
    expect(addNewApp).not.toHaveBeenCalled()
    expect(refreshLibrary).not.toHaveBeenCalled()
    expect(screen.getByText('Changes saved')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  })

  it('clears targetExe with the delete icon and saves an empty value', async () => {
    const { setGameMetadataOverride, setSetting } = renderEditor({
      gameInfo: makeStoreGame(),
      config: { targetExe: '/old/game.exe' }
    })

    const input = getInput('Executable override')
    expect(input).toHaveValue('/old/game.exe')
    const deleteButton = input
      .closest('.textInputFieldWrapper')
      ?.querySelector('button')
    fireEvent.click(deleteButton as HTMLButtonElement)
    await waitFor(() => expect(getInput('Executable override')).toHaveValue(''))
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(setGameMetadataOverride).not.toHaveBeenCalled()
    expect(setSetting).toHaveBeenCalledWith('targetExe', '')
  })
})

describe('GameEditTab Reset to default', () => {
  it('is only shown for store games with a saved metadata override', () => {
    const plain = renderEditor({ gameInfo: makeStoreGame() })
    expect(
      screen.queryByRole('button', { name: 'Reset to default' })
    ).toBeNull()
    plain.unmount()

    const store = renderEditor({
      gameInfo: makeStoreGame({
        overrides: { title: 'Custom title' }
      })
    })
    expect(
      screen.getByRole('button', { name: 'Reset to default' })
    ).toBeInTheDocument()
    store.unmount()

    const sideload = renderEditor({
      gameInfo: makeGameInfo({ overrides: { title: 'Custom title' } })
    })
    expect(
      screen.queryByRole('button', { name: 'Reset to default' })
    ).toBeNull()
    sideload.unmount()
  })

  it('resets title and art without touching targetExe until Save, and Discard restores the baseline', async () => {
    const gameInfo = makeStoreGame({
      overrides: {
        title: 'Custom title',
        art_square: 'https://custom/square.png',
        art_cover: 'https://custom/hero.png'
      }
    })
    const onTitleSaved = jest.fn()
    const { setGameMetadataOverride, setSetting } = renderEditor({
      gameInfo,
      config: { targetExe: '/old/target.exe' },
      onTitleSaved
    })

    const exeInput = getInput('Executable override')
    fireEvent.input(exeInput, { target: { value: '/new/target.exe' } })
    fireEvent.blur(exeInput)
    expect(getInput('Executable override')).toHaveValue('/new/target.exe')

    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }))

    expect(getInput('Game/App Title')).toHaveValue('Store game')
    expect(getInput('Square art')).toHaveValue(
      'https://example.com/store-square.png'
    )
    expect(getInput('Cover/Hero art')).toHaveValue(
      'https://example.com/store-cover.png'
    )
    expect(getInput('Executable override')).toHaveValue('/new/target.exe')
    expect(setGameMetadataOverride).not.toHaveBeenCalled()
    expect(setSetting).not.toHaveBeenCalled()
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(getInput('Game/App Title')).toHaveValue('Custom title')
    expect(getInput('Square art')).toHaveValue('https://custom/square.png')
    expect(getInput('Cover/Hero art')).toHaveValue('https://custom/hero.png')
    expect(getInput('Executable override')).toHaveValue('/old/target.exe')
    expect(
      screen.getByRole('button', { name: 'Reset to default' })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(setGameMetadataOverride).toHaveBeenCalledTimes(1)
    expect(setGameMetadataOverride).toHaveBeenCalledWith({
      appName: 'gog-1',
      title: '',
      art_cover: '',
      art_square: ''
    })
    expect(setSetting).not.toHaveBeenCalled()
    expect(onTitleSaved).toHaveBeenCalledWith('Store game')
    expect(screen.getByText('Changes saved')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Reset to default' })
    ).toBeNull()
  })

  it('works with only an artwork override and hides Reset after saving it', () => {
    const gameInfo = makeStoreGame({
      overrides: { art_square: 'https://custom/square.png' }
    })
    const { setGameMetadataOverride } = renderEditor({ gameInfo })

    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }))
    expect(getInput('Square art')).toHaveValue(
      'https://example.com/store-square.png'
    )
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(setGameMetadataOverride).toHaveBeenCalledWith({
      appName: 'gog-1',
      title: '',
      art_cover: '',
      art_square: ''
    })
    expect(
      screen.queryByRole('button', { name: 'Reset to default' })
    ).toBeNull()
  })

  it('Discard restores a dirty targetExe draft', async () => {
    renderEditor({
      gameInfo: makeStoreGame(),
      config: { targetExe: '/old/target.exe' }
    })

    const input = getInput('Executable override')
    fireEvent.input(input, { target: { value: '/other/target.exe' } })
    fireEvent.blur(input)
    await waitFor(() =>
      expect(getInput('Executable override')).toHaveValue('/other/target.exe')
    )
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
    await waitFor(() =>
      expect(getInput('Executable override')).toHaveValue('/old/target.exe')
    )
    expect(screen.queryByText('Unsaved changes')).toBeNull()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  })
})

describe('GameEditTab store artwork and guard', () => {
  it('falls back to the canonical store art in previews without auto fetching', async () => {
    const gameInfo = makeStoreGame({
      overrides: {
        art_square: 'https://custom/square.png',
        art_cover: 'https://custom/hero.png'
      }
    })
    const { setGameMetadataOverride } = renderEditor({ gameInfo })

    expect((axios as unknown as { get: jest.Mock }).get).not.toHaveBeenCalled()
    expect(previewSrcs()).toEqual([
      encodedImage('https://custom/square.png'),
      encodedImage('https://custom/hero.png')
    ])

    changeInput('Square art', '')
    changeInput('Cover/Hero art', '')

    await waitFor(() =>
      expect(previewSrcs()).toEqual([
        encodedImage('https://example.com/store-square.png'),
        encodedImage('https://example.com/store-cover.png')
      ])
    )
    expect(previewSrcs()).not.toContain(encodedImage(fallbackImage))

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(setGameMetadataOverride).toHaveBeenCalledWith({
      appName: 'gog-1',
      title: '',
      art_cover: '',
      art_square: ''
    })
  })

  it('opens and closes the SGDB picker from a store preview with Escape', async () => {
    renderEditor({ gameInfo: makeStoreGame(), hasSgdbKey: true })

    const preview = await screen.findByRole('button', { name: 'Square art' })
    fireEvent.click(preview)
    const searchInput = await screen.findByRole('textbox', {
      name: 'Search game'
    })
    await waitFor(() => expect(searchInput).toHaveFocus())
    fireEvent.keyDown(searchInput, { key: 'Escape' })

    await waitFor(() =>
      expect(screen.queryByText('SteamGridDB covers')).toBeNull()
    )
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Square art' })).toHaveFocus()
    )
    expect(mockCloseSettingsModal).not.toHaveBeenCalled()
  })

  it('guards the Settings link with the displayed saved title', () => {
    const gameInfo = makeStoreGame({
      overrides: { title: 'Old custom title' }
    })
    const { showDialogModal } = renderEditor({ gameInfo, hasSgdbKey: false })

    changeInput('Game/App Title', 'Dirty title')
    fireEvent.click(screen.getByRole('button', { name: 'Settings → Advanced' }))

    expect(showDialogModal).toHaveBeenCalledTimes(1)
    const options = showDialogModal.mock.calls[0][0]
    expect(options.title).toBe('Discard unsaved changes?')
    expect(options.message).toBe(
      'Your changes to Old custom title have not been saved.'
    )
    expect(
      options.buttons.map((button: { text: string }) => button.text)
    ).toEqual(['Keep editing', 'Discard changes'])
    expect(mockCloseSettingsModal).not.toHaveBeenCalled()

    options.buttons[1].onClick()
    expect(mockCloseSettingsModal).toHaveBeenCalledTimes(1)
    expect(mockNavigate).toHaveBeenCalledWith('/settings/advanced')
  })
})
