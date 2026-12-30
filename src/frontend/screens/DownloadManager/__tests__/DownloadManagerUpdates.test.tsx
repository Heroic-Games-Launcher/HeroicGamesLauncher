/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { GameInfo, GameStatus } from 'common/types'
import type { ContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import DownloadManager from '..'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (
      key: string,
      fallbackOrOptions?: string | Record<string, unknown>,
      maybeOptions?: Record<string, unknown>
    ) => {
      let fallback = key
      let options: Record<string, unknown> = {}
      if (typeof fallbackOrOptions === 'string') {
        fallback = fallbackOrOptions
        options = maybeOptions ?? {}
      } else if (fallbackOrOptions) {
        options = fallbackOrOptions
        const defaultValue = options.defaultValue
        fallback = typeof defaultValue === 'string' ? defaultValue : key
      }
      if (typeof options.count === 'number') {
        const plural =
          options.count === 1
            ? options.defaultValue_one
            : options.defaultValue_other
        if (typeof plural === 'string') fallback = plural
      }
      return fallback.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
        const value = options[name]
        return typeof value === 'string' || typeof value === 'number'
          ? String(value)
          : ''
      })
    },
    i18n: { language: 'en' }
  })
}))

let mockProgress: Record<string, unknown> = {}
jest.mock('frontend/state/InstallProgress', () => ({
  useInstallProgress: (selector: (state: Record<string, unknown>) => unknown) =>
    selector(mockProgress)
}))

const mockUpdateGame = jest.fn<Promise<void>, [Record<string, unknown>]>()
jest.mock('frontend/helpers/library', () => ({
  updateGame: (args: Record<string, unknown>) => mockUpdateGame(args)
}))

jest.mock('frontend/helpers', () => ({
  getStoreName: (runner: string, other: string) =>
    (
      ({ legendary: 'Epic Games', gog: 'GOG', steam: 'Steam' }) as Record<
        string,
        string
      >
    )[runner] ?? other
}))

jest.mock('frontend/helpers/electronStores', () => ({
  downloadManagerStore: {
    set: jest.fn(),
    get: jest.fn()
  }
}))

jest.mock('../components/ProgressHeader', () => () => null)
jest.mock('../components/DownloadLimit', () => () => null)
jest.mock('../components/DownloadManagerItem', () => () => null)

const hollow: GameInfo = {
  app_name: 'hollow',
  runner: 'legendary',
  title: 'Hollow Knight',
  art_cover: '',
  art_square: '',
  install: {},
  is_installed: true,
  canRunOffline: true
}

function makeContext(options: {
  gameUpdates?: string[]
  libraryStatus?: GameStatus[]
}): ContextType {
  const store = {
    library: [hollow],
    login: () => Promise.resolve(''),
    logout: () => Promise.resolve()
  }
  return {
    epic: store,
    gog: { ...store, library: [] },
    amazon: { ...store, library: [], getLoginData: () => Promise.resolve({}) },
    zoom: { ...store, library: [], enabled: true },
    itchio: {
      ...store,
      library: [],
      getLoginData: () => Promise.resolve({ apiKeysUrl: '' }),
      getOAuthUrl: () => Promise.resolve({ url: '' }),
      loginWithOAuthCode: () => Promise.resolve('')
    },
    steam: {
      ...store,
      library: [],
      enabled: true,
      users: [],
      loginQr: () => Promise.resolve({ status: 'error' }),
      logoutUser: () => null
    },
    humbleBundle: { ...store, library: [] },
    gameUpdates: options.gameUpdates ?? [],
    libraryStatus: options.libraryStatus ?? [],
    disableDialogBackdropClose: false,
    help: {
      items: {},
      addHelpItem: jest.fn(),
      removeHelpItem: jest.fn()
    }
  } as unknown as ContextType
}

const getDMQueueInformation = jest.fn()
const handleDMQueueInformation = jest.fn(() => jest.fn())

beforeAll(() => {
  Object.assign(window, {
    api: {
      getDMQueueInformation,
      handleDMQueueInformation
    }
  })
})

beforeEach(() => {
  mockProgress = {}
  mockUpdateGame.mockReset()
  mockUpdateGame.mockResolvedValue(undefined)
  getDMQueueInformation.mockReset()
  getDMQueueInformation.mockResolvedValue({
    elements: [],
    finished: [],
    state: 'idle'
  })
  handleDMQueueInformation.mockReset()
  handleDMQueueInformation.mockReturnValue(jest.fn())
})

describe('DownloadManager updates banner and modal focus', () => {
  it('renders nothing between the header and the hero with no updates', async () => {
    const { container } = render(
      <ContextProvider.Provider value={makeContext({})}>
        <DownloadManager />
      </ContextProvider.Provider>
    )
    await waitFor(() =>
      expect(container.querySelector('.DownloadManager__wrapper')).toBeTruthy()
    )
    expect(
      container.querySelector('.DownloadManager__updatesBanner')
    ).toBeNull()
  })

  it('returns focus to View updates when the modal is closed with Escape', async () => {
    render(
      <ContextProvider.Provider
        value={makeContext({ gameUpdates: ['hollow'] })}
      >
        <DownloadManager />
      </ContextProvider.Provider>
    )
    const trigger = await screen.findByRole('button', {
      name: 'View updates'
    })
    trigger.focus()
    fireEvent.click(trigger)
    expect(
      await screen.findByRole('dialog', { name: 'Updates available' })
    ).toBeTruthy()

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('focuses the Downloads heading when auto-close removes the banner', async () => {
    const { rerender } = render(
      <ContextProvider.Provider
        value={makeContext({ gameUpdates: ['hollow'] })}
      >
        <DownloadManager />
      </ContextProvider.Provider>
    )
    const trigger = await screen.findByRole('button', {
      name: 'View updates'
    })
    fireEvent.click(trigger)
    const updateButton = await screen.findByRole('button', {
      name: 'Update Hollow Knight'
    })
    updateButton.focus()
    fireEvent.click(updateButton)
    await waitFor(() => expect(mockUpdateGame).toHaveBeenCalledTimes(1))

    rerender(
      <ContextProvider.Provider
        value={makeContext({
          gameUpdates: ['hollow'],
          libraryStatus: [{ appName: 'hollow', status: 'queued' }]
        })}
      >
        <DownloadManager />
      </ContextProvider.Provider>
    )

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => {
      const heading = screen.getByRole('heading', { name: 'Downloads' })
      expect(document.activeElement).toBe(heading)
      expect(heading.getAttribute('tabindex')).toBe('-1')
    })
  })
})
