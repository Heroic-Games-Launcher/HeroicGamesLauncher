/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import type { DMQueueElement, GameInfo, GameStatus, Runner } from 'common/types'
import type { ContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import UpdatesBanner from '../components/UpdatesBanner'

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

function game(overrides: Partial<GameInfo> & { app_name: string }): GameInfo {
  return {
    runner: 'legendary',
    title: overrides.app_name,
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: true,
    canRunOffline: true,
    ...overrides
  }
}

function queueElement(
  appName: string,
  runner: Runner = 'legendary'
): DMQueueElement {
  return {
    type: 'update',
    params: {
      appName,
      runner,
      gameInfo: game({ app_name: appName, runner }),
      path: '',
      platformToInstall: 'windows'
    },
    addToQueueTime: 0,
    startTime: 0,
    endTime: 0
  }
}

const hollow = game({ app_name: 'hollow', title: 'Hollow Knight' })
const celeste = game({ app_name: 'celeste', title: 'Celeste', runner: 'gog' })

function makeContext(options: {
  library?: GameInfo[]
  gameUpdates?: string[]
  libraryStatus?: GameStatus[]
}): ContextType {
  const library = options.library ?? []
  const store = {
    library,
    login: () => Promise.resolve(''),
    logout: () => Promise.resolve()
  }
  return {
    epic: store,
    gog: store,
    amazon: { ...store, getLoginData: () => Promise.resolve({}) },
    zoom: { ...store, enabled: true },
    itchio: {
      ...store,
      getLoginData: () => Promise.resolve({ apiKeysUrl: '' }),
      getOAuthUrl: () => Promise.resolve({ url: '' }),
      loginWithOAuthCode: () => Promise.resolve('')
    },
    steam: {
      ...store,
      enabled: true,
      users: [],
      loginQr: () => Promise.resolve({ status: 'error' }),
      logoutUser: () => null
    },
    humbleBundle: store,
    gameUpdates: options.gameUpdates ?? [],
    libraryStatus: options.libraryStatus ?? []
  } as unknown as ContextType
}

describe('UpdatesBanner', () => {
  it('renders nothing when there are no pending updates', () => {
    const { container } = render(
      <ContextProvider.Provider value={makeContext({})}>
        <UpdatesBanner queueElements={[]} onViewUpdates={jest.fn()} />
      </ContextProvider.Provider>
    )
    expect(container.firstChild).toBeNull()
  })

  it('shows the singular/plural count, description and action', () => {
    const onViewUpdates = jest.fn()
    const { rerender } = render(
      <ContextProvider.Provider
        value={makeContext({
          library: [hollow, celeste],
          gameUpdates: ['hollow']
        })}
      >
        <UpdatesBanner queueElements={[]} onViewUpdates={onViewUpdates} />
      </ContextProvider.Provider>
    )

    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.getByText('1 game update available')).toBeTruthy()
    expect(
      screen.getByText('Update them one by one or all at once.')
    ).toBeTruthy()
    const button = screen.getByRole('button', { name: 'View updates' })
    fireEvent.click(button)
    expect(onViewUpdates).toHaveBeenCalledTimes(1)

    rerender(
      <ContextProvider.Provider
        value={makeContext({
          library: [hollow, celeste],
          gameUpdates: ['hollow', 'celeste']
        })}
      >
        <UpdatesBanner queueElements={[]} onViewUpdates={onViewUpdates} />
      </ContextProvider.Provider>
    )
    expect(screen.getByText('2 game updates available')).toBeTruthy()
  })

  it('does not count updates already in the queue', () => {
    render(
      <ContextProvider.Provider
        value={makeContext({
          library: [hollow, celeste],
          gameUpdates: ['hollow', 'celeste']
        })}
      >
        <UpdatesBanner
          queueElements={[queueElement('hollow')]}
          onViewUpdates={jest.fn()}
        />
      </ContextProvider.Provider>
    )
    expect(screen.getByText('1 game update available')).toBeTruthy()
  })
})
