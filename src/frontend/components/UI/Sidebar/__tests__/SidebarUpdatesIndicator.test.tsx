/**
 * @jest-environment jsdom
 */
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { DMQueueElement, GameInfo, GameStatus, Runner } from 'common/types'
import type { ContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import SidebarLinks from '../components/SidebarLinks'

jest.mock('frontend/helpers', () => ({
  openDiscordLink: jest.fn()
}))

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

function makeContext(options: {
  library?: GameInfo[]
  gameUpdates?: string[]
  libraryStatus?: GameStatus[]
  steamLibrary?: GameInfo[]
}): ContextType {
  const library = options.library ?? []
  const store = {
    library,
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
      library: options.steamLibrary ?? [],
      enabled: true,
      users: [],
      loginQr: () => Promise.resolve({ status: 'error' }),
      logoutUser: () => null
    },
    humbleBundle: { ...store, library: [] },
    platform: 'linux',
    disableDiscounts: false,
    refreshLibrary: jest.fn(),
    gameUpdates: options.gameUpdates ?? [],
    libraryStatus: options.libraryStatus ?? [],
    handleExternalLinkDialog: jest.fn(),
    showDialogModal: jest.fn()
  } as unknown as ContextType
}

function renderLinks(
  context: ContextType,
  queueElements: DMQueueElement[] = [],
  options: { collapsed?: boolean } = {}
) {
  const ui = (
    <ContextProvider.Provider value={context}>
      <MemoryRouter>
        <div className={options.collapsed ? 'Sidebar collapsed' : 'Sidebar'}>
          <SidebarLinks queueElements={queueElements} />
        </div>
      </MemoryRouter>
    </ContextProvider.Provider>
  )
  return render(ui)
}

const hollow = game({ app_name: 'hollow', title: 'Hollow Knight' })
const celeste = game({ app_name: 'celeste', title: 'Celeste', runner: 'gog' })
const hades = game({ app_name: 'hades', title: 'Hades', runner: 'steam' })

describe('Sidebar Downloads update indicator', () => {
  it('shows the pending update count with an accessible label and title on the Downloads link', () => {
    const { container } = renderLinks(
      makeContext({
        library: [hollow, celeste, hades],
        gameUpdates: ['hollow', 'celeste', 'hades']
      })
    )

    const downloads = screen.getByRole('link', { name: /Downloads/ })
    const indicator = within(downloads).getByRole('img', {
      name: '3 game updates available'
    })
    expect(indicator.getAttribute('title')).toBe('3 game updates available')
    expect(indicator.textContent).toBe('3')
    expect(indicator.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true'
    )
    expect(
      indicator
        .querySelector('.Sidebar__itemIndicatorCount')
        ?.getAttribute('aria-hidden')
    ).toBe('true')
    expect(indicator.getAttribute('tabindex')).toBeNull()
    expect(indicator.tagName).toBe('SPAN')
    expect(downloads.getAttribute('aria-label')).toBeNull()
    expect(downloads.textContent).toContain('Downloads')
    expect(container.querySelectorAll('.Sidebar__itemIndicator')).toHaveLength(
      1
    )
  })

  it('updates the count live and hides the indicator at zero', () => {
    const contextFor = (updates: string[]) =>
      makeContext({
        library: [hollow, celeste, hades],
        gameUpdates: updates
      })
    const { rerender } = renderLinks(contextFor(['hollow', 'celeste', 'hades']))
    expect(
      within(screen.getByRole('link', { name: /Downloads/ })).getByRole('img')
        .textContent
    ).toBe('3')

    rerender(
      <ContextProvider.Provider value={contextFor(['hollow', 'celeste'])}>
        <MemoryRouter>
          <div className="Sidebar">
            <SidebarLinks queueElements={[]} />
          </div>
        </MemoryRouter>
      </ContextProvider.Provider>
    )
    expect(
      within(screen.getByRole('link', { name: /Downloads/ }))
        .getByRole('img')
        .getAttribute('aria-label')
    ).toBe('2 game updates available')

    rerender(
      <ContextProvider.Provider value={contextFor(['hollow'])}>
        <MemoryRouter>
          <div className="Sidebar">
            <SidebarLinks queueElements={[]} />
          </div>
        </MemoryRouter>
      </ContextProvider.Provider>
    )
    expect(
      within(screen.getByRole('link', { name: /Downloads/ }))
        .getByRole('img')
        .getAttribute('aria-label')
    ).toBe('1 game update available')

    rerender(
      <ContextProvider.Provider value={contextFor([])}>
        <MemoryRouter>
          <div className="Sidebar">
            <SidebarLinks queueElements={[]} />
          </div>
        </MemoryRouter>
      </ContextProvider.Provider>
    )
    expect(
      screen
        .getByRole('link', { name: /Downloads/ })
        .querySelector('.Sidebar__itemIndicator')
    ).toBeNull()
  })

  it('uses the same exclusions as the banner', () => {
    const library = [
      hollow,
      celeste,
      game({ app_name: 'not-installed', is_installed: false }),
      game({ app_name: 'dlc', install: { is_dlc: true } }),
      game({ app_name: 'sideload', runner: 'sideload' }),
      game({ app_name: 'queued' }),
      game({ app_name: 'updating' }),
      hades
    ]
    renderLinks(
      makeContext({
        library,
        gameUpdates: [
          'hollow',
          'hollow',
          'celeste',
          'not-installed',
          'dlc',
          'sideload',
          'queued',
          'updating',
          'hades'
        ],
        libraryStatus: [
          { appName: 'updating', status: 'updating', runner: 'legendary' }
        ]
      }),
      [queueElement('queued')]
    )

    const indicator = within(
      screen.getByRole('link', { name: /Downloads/ })
    ).getByRole('img')
    // hollow (legendary), celeste (gog), hades (steam, from steam library)
    expect(indicator.getAttribute('aria-label')).toBe(
      '3 game updates available'
    )
  })

  it('renders before the accent badge without becoming a focus target', () => {
    renderLinks(
      makeContext({
        library: [hollow, celeste, hades],
        gameUpdates: ['hollow', 'celeste', 'hades'],
        libraryStatus: [
          { appName: 'other', status: 'installing', runner: 'gog' }
        ]
      })
    )

    const downloads = screen.getByRole('link', { name: /Downloads/ })
    const indicator = within(downloads).getByRole('img', {
      name: '3 game updates available'
    })
    const badge = downloads.querySelector('.Sidebar__itemBadge')
    expect(badge?.textContent).toBe('1')
    expect(indicator.nextElementSibling).toBe(badge)
    expect(downloads.querySelectorAll('button, a, [tabindex]')).toHaveLength(0)
    expect(indicator.className).toBe('Sidebar__itemIndicator')
    expect(indicator.hasAttribute('tabindex')).toBe(false)
  })

  it('keeps the indicator outside the label in the collapsed sidebar', () => {
    renderLinks(
      makeContext({
        library: [hollow],
        gameUpdates: ['hollow'],
        libraryStatus: [
          { appName: 'other', status: 'installing', runner: 'gog' }
        ]
      }),
      [],
      { collapsed: true }
    )

    const downloads = screen.getByRole('link', { name: /Downloads/ })
    const indicator = within(downloads).getByRole('img', {
      name: '1 game update available'
    })
    expect(indicator.parentElement).toBe(downloads)
    expect(indicator.previousElementSibling?.textContent).toBe('Downloads')
    expect(
      indicator
        .querySelector('.Sidebar__itemIndicatorCount')
        ?.getAttribute('aria-hidden')
    ).toBe('true')
    expect(downloads.querySelector('.Sidebar__itemBadge')?.textContent).toBe(
      '1'
    )
  })
})
