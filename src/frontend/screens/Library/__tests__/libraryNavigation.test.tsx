/**
 * @jest-environment jsdom
 */
import React, { useContext, useLayoutEffect } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation
} from 'react-router-dom'

import type { GameInfo } from 'common/types'
import ContextProvider from 'frontend/state/ContextProvider'
import BackButton from 'frontend/components/UI/BackButton'
import { getGamePageBackNavigation } from 'frontend/screens/Game/GamePage/backNavigation'
import Library from '..'
import { clearRememberedLibraryNavigationState } from '../navigationState'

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

jest.mock('../components/LibraryHeader', () => () => null)
jest.mock('../components/LibraryTour', () => () => null)
jest.mock('../components/RecentlyPlayed', () => () => null)
jest.mock('../components/EmptyLibrary', () => () => null)
jest.mock('../components/CategoriesManager', () => () => null)

jest.mock('../components/GameCard', () => {
  const { Link } =
    jest.requireActual<typeof import('react-router-dom')>('react-router-dom')

  return ({
    gameInfo
  }: {
    gameInfo: { runner: string; app_name: string; title: string }
  }) =>
    mockReact.createElement(
      Link,
      {
        to: `/gamepage/${gameInfo.runner}/${gameInfo.app_name}`,
        state: { gameInfo }
      },
      gameInfo.title
    )
})

const makeGame = (app_name: string, title: string): GameInfo =>
  ({
    app_name,
    title,
    runner: 'legendary',
    is_installed: false,
    canRunOffline: true,
    install: { is_dlc: false, platform: 'Windows' }
  }) as GameInfo

const games = [
  makeGame('celeste', 'Celeste'),
  makeGame('cuphead', 'Cuphead'),
  makeGame('doom', 'Doom'),
  makeGame('hades', 'Hades')
]

function GamePageStub() {
  const location = useLocation() as {
    state?: { fromDM?: boolean } | null
  }
  const backNavigation = getGamePageBackNavigation(location.state)

  useLayoutEffect(() => {
    // The real game page fills the viewport: Chromium clamps body to the top
    // and fires a scroll event during the route transition.
    document.body.scrollTop = 0
    document.body.dispatchEvent(new Event('scroll'))
  }, [])

  return (
    <div>
      <h1>Game page</h1>
      <BackButton
        to={backNavigation.to}
        state={backNavigation.state}
        label="Back to library"
        iconOnly
      />
      <Link
        to="/"
        onClick={() => window.localStorage.setItem('scrollPosition', '0')}
      >
        Sidebar library
      </Link>
    </div>
  )
}

function TestRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Library />} />
      <Route path="/gamepage/:runner/:appName" element={<GamePageStub />} />
    </Routes>
  )
}

function renderLibrary() {
  function Wrapper() {
    const context = useContext(ContextProvider)

    return (
      <ContextProvider.Provider
        value={{
          ...context,
          platform: 'win32',
          epic: {
            ...context.epic,
            username: 'tester',
            library: games
          }
        }}
      >
        <MemoryRouter initialEntries={['/']}>
          <TestRoutes />
        </MemoryRouter>
      </ContextProvider.Provider>
    )
  }

  return render(<Wrapper />)
}

const layoutClass = (layout: string) =>
  layout === 'grid' ? '.gameList' : '.gameListLayout'

describe('Library navigation state', () => {
  let scrollTo: jest.Mock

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
    window.localStorage.clear()
    clearRememberedLibraryNavigationState()
    window.history.replaceState({}, '', '/')
    document.body.scrollTop = 0
    scrollTo = jest.fn((_x: number, y: number) => {
      document.body.scrollTop = y
    })
    Object.defineProperty(document.body, 'scrollTo', {
      configurable: true,
      writable: true,
      value: scrollTo
    })
  })

  it.each(['grid', 'list'])(
    'restores the alphabet filter, scroll position and %s layout when returning from a game page',
    (layout) => {
      window.localStorage.setItem('layout', layout)
      const { container } = renderLibrary()
      expect(container.querySelector(layoutClass(layout))).not.toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'C' }))
      expect(screen.getByText('Celeste')).toBeTruthy()
      expect(screen.getByText('Cuphead')).toBeTruthy()
      expect(screen.queryByText('Doom')).toBeNull()

      document.body.scrollTop = 640
      fireEvent.scroll(document.body)
      scrollTo.mockClear()

      fireEvent.click(screen.getByRole('link', { name: 'Celeste' }))
      expect(screen.getByRole('heading', { name: 'Game page' })).toBeTruthy()
      expect(document.body.scrollTop).toBe(0)

      fireEvent.click(screen.getByRole('link', { name: 'Back to library' }))

      expect(screen.getByText('Celeste')).toBeTruthy()
      expect(screen.getByText('Cuphead')).toBeTruthy()
      expect(screen.queryByText('Doom')).toBeNull()
      expect(
        screen.getByRole('button', { name: 'C' }).getAttribute('aria-pressed')
      ).toBe('true')
      expect(scrollTo).toHaveBeenCalledWith(0, 640)
      expect(document.body.scrollTop).toBe(640)
      expect(container.querySelector(layoutClass(layout))).not.toBeNull()
    }
  )

  it.each(['grid', 'list'])(
    'ignores scroll events fired while leaving the Library before it unmounts (%s)',
    (layout) => {
      window.localStorage.setItem('layout', layout)
      const { container } = renderLibrary()

      fireEvent.click(screen.getByRole('button', { name: 'C' }))
      document.body.scrollTop = 640
      fireEvent.scroll(document.body)
      scrollTo.mockClear()

      // The hash router updates the URL before React unmounts the Library, so
      // the scroll clamp can fire while this screen is still mounted.
      window.location.hash = '#/gamepage/sideload/celeste'
      document.body.scrollTop = 0
      fireEvent.scroll(document.body)

      fireEvent.click(screen.getByRole('link', { name: 'Celeste' }))
      expect(screen.getByRole('heading', { name: 'Game page' })).toBeTruthy()
      window.history.replaceState({}, '', '/')

      fireEvent.click(screen.getByRole('link', { name: 'Back to library' }))

      expect(screen.getByText('Celeste')).toBeTruthy()
      expect(screen.queryByText('Doom')).toBeNull()
      expect(scrollTo).toHaveBeenCalledWith(0, 640)
      expect(document.body.scrollTop).toBe(640)
      expect(container.querySelector(layoutClass(layout))).not.toBeNull()
    }
  )

  it('does not restore the remembered state when the Library is opened from the sidebar', () => {
    renderLibrary()

    fireEvent.click(screen.getByRole('button', { name: 'C' }))
    document.body.scrollTop = 640
    fireEvent.scroll(document.body)
    fireEvent.click(screen.getByRole('link', { name: 'Celeste' }))
    expect(screen.getByRole('heading', { name: 'Game page' })).toBeTruthy()
    scrollTo.mockClear()

    fireEvent.click(screen.getByRole('link', { name: 'Sidebar library' }))

    expect(screen.getByText('Doom')).toBeTruthy()
    expect(screen.getByText('Hades')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'C' }).getAttribute('aria-pressed')
    ).toBe('false')
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
  })
})
