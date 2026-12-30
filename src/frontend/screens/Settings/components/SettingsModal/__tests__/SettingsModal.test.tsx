/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { GameInfo } from 'common/types'
import type { ContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import { SettingsModalWrapper } from '..'

const mockNavigate = jest.fn()
const mockCloseSettingsModal = jest.fn()
let mockSettingsModalProps: Record<string, unknown> = { isOpen: false }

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
  return {
    useTranslation: () => ({ t, i18n: { language: 'en' } })
  }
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
    keys: () => ({
      closeSettingsModal: mockCloseSettingsModal,
      settingsModalProps: mockSettingsModalProps
    })
  }
}))

jest.mock('frontend/screens/Settings/sections', () => ({
  GamesSettings: jest.requireActual(
    'frontend/screens/Settings/sections/GamesSettings'
  ).default
}))

jest.mock('frontend/screens/Settings/sections/LogSettings', () => () => null)
jest.mock(
  'frontend/screens/Settings/sections/CategorySettings',
  () => () => null
)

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

function renderModal(gameInfo = makeGameInfo(), tab = 'edit') {
  const refreshLibrary = jest.fn().mockResolvedValue(undefined)
  const showDialogModal = jest.fn()
  const context = {
    platform: 'win32',
    isRTL: false,
    refreshLibrary,
    showDialogModal
  } as unknown as ContextType

  mockSettingsModalProps = {
    isOpen: true,
    type: 'settings',
    gameInfo,
    tab
  }

  return {
    ...render(
      <ContextProvider.Provider value={context}>
        <SettingsModalWrapper />
      </ContextProvider.Provider>
    ),
    refreshLibrary,
    showDialogModal
  }
}

beforeEach(() => {
  mockNavigate.mockReset()
  mockCloseSettingsModal.mockReset()
  localStorage.clear()
  Object.defineProperty(window, 'platform', {
    configurable: true,
    writable: true,
    value: 'win32'
  })
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      requestGameSettings: jest.fn().mockResolvedValue({ winePrefix: '' }),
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

const makeStoreGame = (overrides: Partial<GameInfo> = {}): GameInfo =>
  makeGameInfo({
    app_name: 'gog-1',
    runner: 'gog',
    title: 'Store game',
    ...overrides
  })

const openEditor = async () => {
  await screen.findByRole('heading', { name: 'Details' })
  return screen.getByRole('textbox', {
    name: 'Game/App Title'
  })
}

const subtitle = () => document.querySelector('.settingsModal__subtitle')

describe('SettingsModal sideload close guard', () => {
  it('closes immediately when the App tab is clean', async () => {
    const { showDialogModal } = renderModal()
    await openEditor()

    fireEvent.click(screen.getByRole('button', { name: 'close' }))

    expect(showDialogModal).not.toHaveBeenCalled()
    expect(mockCloseSettingsModal).toHaveBeenCalledTimes(1)
  })

  it('asks before closing with a dirty draft and respects the choice', async () => {
    const { showDialogModal } = renderModal()
    const title = await openEditor()

    fireEvent.input(title, { target: { value: 'Dirty title' } })
    await screen.findByText('Unsaved changes')

    fireEvent.click(screen.getByRole('button', { name: 'close' }))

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
    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument()
    expect(title).toHaveValue('Dirty title')

    // Keep editing leaves everything unchanged.
    options.buttons[0].onClick?.()
    expect(mockCloseSettingsModal).not.toHaveBeenCalled()
    expect(title).toHaveValue('Dirty title')

    // Discard changes closes the settings modal.
    options.buttons[1].onClick()
    expect(mockCloseSettingsModal).toHaveBeenCalledTimes(1)
  })

  it('guards Escape with the same unsaved changes confirmation', async () => {
    const { showDialogModal } = renderModal()
    const title = await openEditor()

    fireEvent.input(title, { target: { value: 'Dirty title' } })
    await screen.findByText('Unsaved changes')

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

    expect(showDialogModal).toHaveBeenCalledTimes(1)
    expect(mockCloseSettingsModal).not.toHaveBeenCalled()
  })

  it('updates the header subtitle after saving and then closes without asking', async () => {
    const { showDialogModal } = renderModal()
    const title = await openEditor()

    fireEvent.input(title, { target: { value: 'Saved title' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await screen.findByText('Changes saved')
    expect(
      document.querySelector('.settingsModal__subtitle')
    ).toHaveTextContent('Saved title')
    expect(showDialogModal).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'close' }))

    expect(showDialogModal).not.toHaveBeenCalled()
    expect(mockCloseSettingsModal).toHaveBeenCalledTimes(1)
  })
})

describe('SettingsModal store title and guards', () => {
  it('starts the subtitle from the displayed override title and updates after save', async () => {
    const gameInfo = makeStoreGame({
      overrides: { title: 'Displayed override' }
    })
    const { showDialogModal } = renderModal(gameInfo)
    const title = await openEditor()

    expect(subtitle()).toHaveTextContent('Displayed override')
    expect(title).toHaveValue('Displayed override')

    fireEvent.input(title, { target: { value: 'Saved override' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await screen.findByText('Changes saved')
    expect(window.api.setGameMetadataOverride).toHaveBeenCalledWith({
      appName: 'gog-1',
      title: 'Saved override',
      art_cover: '',
      art_square: ''
    })
    expect(subtitle()).toHaveTextContent('Saved override')
    expect(showDialogModal).not.toHaveBeenCalled()
  })

  it('updates the subtitle back to the canonical title after Reset and Save', async () => {
    const gameInfo = makeStoreGame({
      title: 'Canonical title',
      art_square: 'https://example.com/canonical-square.png',
      art_cover: 'https://example.com/canonical-cover.png',
      overrides: {
        title: 'Custom title',
        art_square: 'https://example.com/custom-square.png',
        art_cover: 'https://example.com/custom-cover.png'
      }
    })
    renderModal(gameInfo)
    const title = await openEditor()

    expect(subtitle()).toHaveTextContent('Custom title')
    expect(title).toHaveValue('Custom title')

    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }))
    expect(title).toHaveValue('Canonical title')
    expect(await screen.findByText('Unsaved changes')).toBeInTheDocument()
    expect(window.api.setGameMetadataOverride).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Changes saved')
    expect(window.api.setGameMetadataOverride).toHaveBeenCalledWith({
      appName: 'gog-1',
      title: '',
      art_cover: '',
      art_square: ''
    })
    expect(subtitle()).toHaveTextContent('Canonical title')
    expect(
      screen.queryByRole('button', { name: 'Reset to default' })
    ).toBeNull()
  })

  it('guards a dirty store draft with the displayed title', async () => {
    const { showDialogModal } = renderModal(
      makeStoreGame({ overrides: { title: 'Old displayed title' } })
    )
    const title = await openEditor()

    fireEvent.input(title, { target: { value: 'Dirty store title' } })
    await screen.findByText('Unsaved changes')

    fireEvent.click(screen.getByRole('button', { name: 'close' }))

    expect(showDialogModal).toHaveBeenCalledTimes(1)
    const options = showDialogModal.mock.calls[0][0]
    expect(options.title).toBe('Discard unsaved changes?')
    expect(options.message).toBe(
      'Your changes to Old displayed title have not been saved.'
    )
    expect(
      options.buttons.map((button: { text: string }) => button.text)
    ).toEqual(['Keep editing', 'Discard changes'])
    expect(mockCloseSettingsModal).not.toHaveBeenCalled()

    options.buttons[1].onClick()
    expect(mockCloseSettingsModal).toHaveBeenCalledTimes(1)
  })
})
