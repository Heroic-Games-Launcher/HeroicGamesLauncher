/**
 * @jest-environment jsdom
 */
import React, { useContext } from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import type { GameInfo } from 'common/types'
import ContextProvider from 'frontend/state/ContextProvider'
import Library from '..'

const mockReact = React

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallbackOrOptions?: unknown) => {
      if (typeof fallbackOrOptions === 'string') return fallbackOrOptions
      if (fallbackOrOptions && typeof fallbackOrOptions === 'object') {
        const options = fallbackOrOptions as {
          defaultValue_one?: string
          defaultValue_other?: string
        }
        return options.defaultValue_other ?? options.defaultValue_one ?? _key
      }
      return _key
    }
  })
}))

jest.mock('frontend/components/UI', () => ({
  SectionHeader: ({
    title,
    subtitle
  }: {
    title?: React.ReactNode
    subtitle?: React.ReactNode
  }) => mockReact.createElement('div', null, title, subtitle),
  Tooltip: ({ children }: { children?: React.ReactNode }) =>
    mockReact.createElement(React.Fragment, null, children),
  UpdateComponent: () => null
}))

jest.mock('frontend/helpers', () => ({
  getGameInfo: jest.fn()
}))

jest.mock('frontend/state/InstallGameModal', () => ({
  openInstallGameModal: jest.fn()
}))

jest.mock('../components/LibraryHeader', () => {
  const { createElement, useContext } =
    jest.requireActual<typeof import('react')>('react')
  const { default: LibraryContext } =
    jest.requireActual<typeof import('../LibraryContext')>('../LibraryContext')

  return function MockLibraryHeader() {
    const { showFreeGames, showItchioBundles, showItchioSoftware } =
      useContext(LibraryContext)

    return createElement(
      'div',
      { 'data-testid': 'itchio-toggle-state' },
      `free:${String(showFreeGames)},bundles:${String(showItchioBundles)},software:${String(showItchioSoftware)}`
    )
  }
})

jest.mock('../components/LibraryTour', () => () => null)
jest.mock('../components/RecentlyPlayed', () => () => null)
jest.mock('../components/EmptyLibrary', () => () => null)
jest.mock('../components/CategoriesManager', () => () => null)

jest.mock('../components/GameCard', () => {
  function MockGameCard({
    gameInfo
  }: {
    gameInfo: { title: string }
  }): JSX.Element {
    return mockReact.createElement('div', null, gameInfo.title)
  }

  return MockGameCard
})

const storage = window.localStorage

function itchioGame(
  app_name: string,
  title: string,
  extra: Partial<GameInfo> = {}
): GameInfo {
  return {
    app_name,
    title,
    runner: 'itchio',
    is_installed: false,
    canRunOffline: true,
    install: { is_dlc: false, platform: 'Windows' },
    ...extra
  } as GameInfo
}

const normalGame = itchioGame('normal-game', 'Normal Game', {
  itchio_source: 'owned',
  itchio_status: 'owned',
  itchio_classification: 'game'
})
const freeGame = itchioGame('free-game', 'Free Game', {
  itchio_source: 'owned',
  itchio_status: 'free',
  itchio_classification: 'game'
})
const bundleGame = itchioGame('bundle-game', 'Bundle Game', {
  itchio_source: 'bundle',
  itchio_status: 'owned',
  itchio_classification: 'game'
})
const softwareGame = itchioGame('software-game', 'Software Game', {
  itchio_source: 'owned',
  itchio_status: 'owned',
  itchio_classification: 'tool'
})

type LibraryOptions = {
  username?: string
  library?: GameInfo[]
  refreshing?: boolean
  refreshingInTheBackground?: boolean
}

function LibraryHarness({
  username,
  library,
  refreshing,
  refreshingInTheBackground
}: LibraryOptions) {
  const context = useContext(ContextProvider)

  return (
    <ContextProvider.Provider
      value={{
        ...context,
        refreshing: refreshing ?? false,
        refreshingInTheBackground: refreshingInTheBackground ?? true,
        itchio: {
          ...context.itchio,
          username,
          library: library ?? []
        }
      }}
    >
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Library />} />
        </Routes>
      </MemoryRouter>
    </ContextProvider.Provider>
  )
}

function renderLibrary(options: LibraryOptions = {}) {
  let currentOptions: LibraryOptions = {
    username: 'itchio-player',
    library: [normalGame],
    refreshing: false,
    refreshingInTheBackground: true,
    ...options
  }
  const result = render(<LibraryHarness {...currentOptions} />)

  return {
    ...result,
    update: (nextOptions: LibraryOptions) => {
      currentOptions = { ...currentOptions, ...nextOptions }
      result.rerender(<LibraryHarness {...currentOptions} />)
    }
  }
}

beforeAll(() => {
  Object.defineProperty(window, 'IntersectionObserver', {
    configurable: true,
    value: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  })
})

beforeEach(() => {
  storage.clear()
  window.history.replaceState({}, '', '/')
  document.body.scrollTop = 0
  Object.defineProperty(document.body, 'scrollTo', {
    configurable: true,
    writable: true,
    value: jest.fn((_x: number, y: number) => {
      document.body.scrollTop = y
    })
  })
})

describe('itch.io category toggle auto-uncheck', () => {
  it('clears legacy true flags when the account has no itch.io category games', () => {
    storage.setItem('show_free_only', 'true')
    storage.setItem('show_bundles_only', 'true')
    storage.setItem('show_itchio_software_only', 'true')

    renderLibrary({ library: [normalGame] })

    expect(storage.getItem('show_free_only')).toBe('false')
    expect(storage.getItem('show_bundles_only')).toBe('false')
    expect(storage.getItem('show_itchio_software_only')).toBe('false')
    expect(screen.getByTestId('itchio-toggle-state').textContent).toBe(
      'free:false,bundles:false,software:false'
    )
  })

  it('unchecks and persists bundles off when none exist, then keeps a returning bundle hidden', () => {
    storage.setItem('show_bundles_only', 'true')

    const { update } = renderLibrary({ library: [normalGame] })

    expect(storage.getItem('show_bundles_only')).toBe('false')
    expect(screen.getByTestId('itchio-toggle-state').textContent).toBe(
      'free:false,bundles:false,software:false'
    )
    expect(screen.getByText('Normal Game')).toBeTruthy()

    // A later refresh brings a bundle back. The toggle must stay unchecked,
    // so the bundle remains hidden instead of reappearing selected.
    update({ library: [normalGame, bundleGame] })

    expect(storage.getItem('show_bundles_only')).toBe('false')
    expect(screen.getByTestId('itchio-toggle-state').textContent).toBe(
      'free:false,bundles:false,software:false'
    )
    expect(screen.queryByText('Bundle Game')).toBeNull()
    expect(screen.getByText('Normal Game')).toBeTruthy()
  })

  it('keeps an enabled category toggle when its games exist', () => {
    storage.setItem('show_bundles_only', 'true')
    storage.setItem('show_free_only', 'true')
    storage.setItem('show_itchio_software_only', 'true')

    renderLibrary({ library: [bundleGame, freeGame, softwareGame] })

    expect(storage.getItem('show_bundles_only')).toBe('true')
    expect(storage.getItem('show_free_only')).toBe('true')
    expect(storage.getItem('show_itchio_software_only')).toBe('true')
    expect(screen.getByTestId('itchio-toggle-state').textContent).toBe(
      'free:true,bundles:true,software:true'
    )
    expect(screen.getByText('Bundle Game')).toBeTruthy()
    expect(screen.getByText('Free Game')).toBeTruthy()
    expect(screen.getByText('Software Game')).toBeTruthy()
  })

  it('does not clear toggles while a refresh is in progress, then clears when it ends', () => {
    storage.setItem('show_free_only', 'true')
    storage.setItem('show_bundles_only', 'true')
    storage.setItem('show_itchio_software_only', 'true')

    const { update } = renderLibrary({
      library: [normalGame],
      refreshing: true,
      refreshingInTheBackground: false
    })

    expect(storage.getItem('show_free_only')).toBe('true')
    expect(storage.getItem('show_bundles_only')).toBe('true')
    expect(storage.getItem('show_itchio_software_only')).toBe('true')
    expect(screen.getByTestId('itchio-toggle-state').textContent).toBe(
      'free:true,bundles:true,software:true'
    )

    // Background refreshes finish with refreshing=false while
    // refreshingInTheBackground stays true; the effect must still run.
    update({
      refreshing: false,
      refreshingInTheBackground: true
    })

    expect(storage.getItem('show_free_only')).toBe('false')
    expect(storage.getItem('show_bundles_only')).toBe('false')
    expect(storage.getItem('show_itchio_software_only')).toBe('false')
    expect(screen.getByTestId('itchio-toggle-state').textContent).toBe(
      'free:false,bundles:false,software:false'
    )
  })

  it('preserves flags while logged out and after logging back in', () => {
    storage.setItem('show_free_only', 'true')
    storage.setItem('show_bundles_only', 'true')
    storage.setItem('show_itchio_software_only', 'true')

    const { update } = renderLibrary({
      username: undefined,
      library: []
    })

    expect(storage.getItem('show_free_only')).toBe('true')
    expect(storage.getItem('show_bundles_only')).toBe('true')
    expect(storage.getItem('show_itchio_software_only')).toBe('true')
    expect(screen.getByTestId('itchio-toggle-state').textContent).toBe(
      'free:true,bundles:true,software:true'
    )

    update({
      username: 'itchio-player',
      library: [bundleGame, freeGame, softwareGame]
    })

    expect(storage.getItem('show_free_only')).toBe('true')
    expect(storage.getItem('show_bundles_only')).toBe('true')
    expect(storage.getItem('show_itchio_software_only')).toBe('true')
    expect(screen.getByTestId('itchio-toggle-state').textContent).toBe(
      'free:true,bundles:true,software:true'
    )
  })
})
