/**
 * @jest-environment jsdom
 */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import type {
  DMQueueElement,
  DownloadManagerState,
  GameInfo,
  GameStatus,
  InstallProgress,
  Runner
} from 'common/types'
import type { ContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import UpdatesModal from '../components/UpdatesModal'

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

let mockProgress: Record<string, InstallProgress | undefined> = {}
jest.mock('frontend/state/InstallProgress', () => ({
  useInstallProgress: (
    selector: (state: Record<string, InstallProgress | undefined>) => unknown
  ) => selector(mockProgress)
}))

const mockUpdateGame = jest.fn<Promise<void>, [Record<string, unknown>]>()
jest.mock('frontend/helpers/library', () => ({
  updateGame: (args: Record<string, unknown>) => mockUpdateGame(args)
}))

jest.mock('frontend/helpers', () => ({
  getStoreName: (runner: string, other: string) =>
    (
      ({
        legendary: 'Epic Games',
        gog: 'GOG',
        steam: 'Steam',
        nile: 'Amazon Games',
        itchio: 'itch.io',
        'humble-bundle': 'Humble Bundle'
      }) as Record<string, string>
    )[runner] ?? other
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
  runner: Runner = 'legendary',
  extra: Partial<DMQueueElement> = {}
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
    endTime: 0,
    ...extra
  }
}

const hollow = game({
  app_name: 'hollow',
  title: 'Hollow Knight',
  runner: 'legendary',
  art_cover: 'https://example.com/hollow.jpg'
})
const celeste = game({
  app_name: 'celeste',
  title: 'Celeste',
  runner: 'gog'
})
const hades = game({ app_name: 'hades', title: 'Hades', runner: 'steam' })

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
    libraryStatus: options.libraryStatus ?? [],
    disableDialogBackdropClose: false
  } as unknown as ContextType
}

function renderModal(options: {
  context: ContextType
  queueElements?: DMQueueElement[]
  queueState?: DownloadManagerState
  finished?: DMQueueElement[]
  onClose?: () => void
}) {
  const onClose = options.onClose ?? jest.fn()
  const queueElements = options.queueElements ?? []
  const queueState = options.queueState ?? 'idle'
  const finished = options.finished ?? []
  const result = render(
    <ContextProvider.Provider value={options.context}>
      <UpdatesModal
        queueElements={queueElements}
        queueState={queueState}
        finished={finished}
        onClose={onClose}
      />
    </ContextProvider.Provider>
  )
  return {
    ...result,
    onClose,
    rerenderModal: (next: {
      context: ContextType
      queueElements?: DMQueueElement[]
      queueState?: DownloadManagerState
      finished?: DMQueueElement[]
    }) =>
      result.rerender(
        <ContextProvider.Provider value={next.context}>
          <UpdatesModal
            queueElements={next.queueElements ?? queueElements}
            queueState={next.queueState ?? queueState}
            finished={next.finished ?? finished}
            onClose={onClose}
          />
        </ContextProvider.Provider>
      )
  }
}

beforeEach(() => {
  mockProgress = {}
  mockUpdateGame.mockReset()
  mockUpdateGame.mockResolvedValue(undefined)
})

describe('UpdatesModal', () => {
  it('renders header, count, rows sorted A-Z and footer actions', () => {
    renderModal({
      context: makeContext({
        library: [hollow, celeste, hades],
        gameUpdates: ['hollow', 'celeste', 'hades']
      })
    })

    const dialog = screen.getByRole('dialog', { name: 'Updates available' })
    expect(dialog).toBeTruthy()
    expect(
      within(dialog).getByRole('heading', { name: 'Updates available' })
    ).toBeTruthy()
    expect(within(dialog).getByText('3 games')).toBeTruthy()

    const rows = within(dialog).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Celeste'),
      expect.stringContaining('Hades'),
      expect.stringContaining('Hollow Knight')
    ])
    expect(within(rows[0]).getByText('GOG')).toBeTruthy()
    expect(within(rows[2]).getByText('Epic Games')).toBeTruthy()
    expect(
      within(dialog).getByRole('button', { name: 'Update Celeste' })
    ).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeTruthy()
    expect(
      within(dialog).getByRole('button', { name: 'Update all' })
    ).toBeTruthy()
    // cover image with alt and title attribute
    expect(within(dialog).getByAltText('Hollow Knight')).toBeTruthy()
    expect(
      within(rows[2]).getByText('Hollow Knight').getAttribute('title')
    ).toBe('Hollow Knight')
  })

  it('renders queued, preparing, updating and paused rows inline', () => {
    mockProgress = {
      hollow_legendary: { percent: 42, eta: '', downSpeed: 100 }
    }
    renderModal({
      context: makeContext({
        library: [hollow, celeste, hades],
        gameUpdates: ['hollow', 'celeste', 'hades'],
        libraryStatus: []
      }),
      queueElements: [
        queueElement('hollow', 'legendary'),
        queueElement('celeste', 'gog')
      ],
      queueState: 'running'
    })

    expect(screen.getByText('Queued')).toBeTruthy()
    expect(screen.getByText('Updating')).toBeTruthy()
    const progress = screen.getByRole('progressbar', {
      name: 'Updating Hollow Knight'
    })
    expect(progress.getAttribute('aria-valuenow')).toBe('42')
    expect(screen.getByText('42%')).toBeTruthy()
    expect(screen.getByText('Hades')).toBeTruthy()
  })

  it('shows Preparing with an indeterminate progress bar before the first progress', () => {
    renderModal({
      context: makeContext({
        library: [hollow],
        gameUpdates: ['hollow']
      }),
      queueElements: [queueElement('hollow')],
      queueState: 'running'
    })

    expect(screen.getByText('Preparing…')).toBeTruthy()
    const progress = screen.getByRole('progressbar', {
      name: 'Updating Hollow Knight'
    })
    expect(progress.getAttribute('aria-valuenow')).toBeNull()
  })

  it('shows a paused badge and a frozen warning bar for the current item', () => {
    mockProgress = {
      hollow_legendary: { percent: 64, eta: '' }
    }
    renderModal({
      context: makeContext({
        library: [hollow],
        gameUpdates: ['hollow']
      }),
      queueElements: [queueElement('hollow')],
      queueState: 'paused'
    })

    expect(screen.getByText('Paused')).toBeTruthy()
    const progress = screen.getByRole('progressbar', {
      name: 'Updating Hollow Knight'
    })
    expect(progress.getAttribute('aria-valuenow')).toBe('64')
    expect(progress.classList.contains('ProgressBar--warning')).toBe(true)
  })

  it('calls updateGame once, keeps the modal open with other rows and moves focus to the next actionable button', async () => {
    let resolveUpdate: () => void = () => undefined
    mockUpdateGame.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveUpdate = () => resolve()
        })
    )
    const { rerenderModal, onClose } = renderModal({
      context: makeContext({
        library: [hollow, celeste, hades],
        gameUpdates: ['hollow', 'celeste', 'hades']
      })
    })

    const updateCeleste = screen.getByRole('button', { name: 'Update Celeste' })
    updateCeleste.focus()
    fireEvent.click(updateCeleste)

    expect(mockUpdateGame).toHaveBeenCalledTimes(1)
    expect(mockUpdateGame).toHaveBeenCalledWith({
      appName: 'celeste',
      runner: 'gog',
      gameInfo: celeste
    })
    expect(updateCeleste.hasAttribute('disabled')).toBe(true)
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Update Hades' })
    )

    rerenderModal({
      context: makeContext({
        library: [hollow, celeste, hades],
        gameUpdates: ['hollow', 'celeste', 'hades'],
        libraryStatus: [{ appName: 'celeste', status: 'queued' }]
      }),
      queueElements: [
        queueElement('hollow', 'legendary'),
        queueElement('celeste', 'gog')
      ],
      queueState: 'running'
    })
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Update Celeste' })).toBeNull()
    expect(screen.getByText('Queued')).toBeTruthy()
    expect(screen.getByText('3 games')).toBeTruthy()

    resolveUpdate()
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'Celeste added to the Downloads queue'
      )
    )
  })

  it('re-enables the row button and keeps it available when updateGame rejects', async () => {
    mockUpdateGame.mockRejectedValueOnce(new Error('offline'))
    renderModal({
      context: makeContext({
        library: [hollow, celeste],
        gameUpdates: ['hollow', 'celeste']
      })
    })

    const button = screen.getByRole('button', { name: 'Update Celeste' })
    fireEvent.click(button)
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))
    expect(button).toBeTruthy()
    expect(screen.queryByText('Failed')).toBeNull()
  })

  it('queues Update all sequentially in list order, disables with aria-busy and announces the batch', async () => {
    const resolvers: Array<() => void> = []
    mockUpdateGame.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolvers.push(resolve)
        })
    )
    renderModal({
      context: makeContext({
        library: [hollow, celeste, hades],
        gameUpdates: ['hollow', 'celeste', 'hades']
      })
    })

    const updateAll = screen.getByRole('button', { name: 'Update all' })
    fireEvent.click(updateAll)

    expect(updateAll.hasAttribute('disabled')).toBe(true)
    expect(updateAll.getAttribute('aria-busy')).toBe('true')
    expect(mockUpdateGame).toHaveBeenCalledTimes(1)
    expect(mockUpdateGame.mock.calls[0][0]).toMatchObject({
      appName: 'celeste'
    })

    resolvers[0]()
    await waitFor(() => expect(mockUpdateGame).toHaveBeenCalledTimes(2))
    expect(mockUpdateGame.mock.calls[1][0]).toMatchObject({
      appName: 'hades'
    })

    resolvers[1]()
    await waitFor(() => expect(mockUpdateGame).toHaveBeenCalledTimes(3))
    expect(mockUpdateGame.mock.calls[2][0]).toMatchObject({
      appName: 'hollow'
    })

    resolvers[2]()
    await waitFor(() => expect(updateAll.hasAttribute('disabled')).toBe(false))
    expect(screen.getByRole('status').textContent).toBe(
      '3 games added to the Downloads queue'
    )
  })

  it('auto-closes when the last actionable row leaves', async () => {
    const onClose = jest.fn()
    const { rerenderModal } = renderModal({
      context: makeContext({
        library: [hollow],
        gameUpdates: ['hollow']
      }),
      onClose
    })
    expect(onClose).not.toHaveBeenCalled()

    rerenderModal({
      context: makeContext({
        library: [hollow],
        gameUpdates: []
      })
    })
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('closes immediately when opened with no actionable rows', async () => {
    const onClose = jest.fn()
    renderModal({
      context: makeContext({ library: [hollow], gameUpdates: [] }),
      onClose
    })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('pins a failed row started in the modal and supports retry', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1000)
    const { rerenderModal } = renderModal({
      context: makeContext({
        library: [hollow, celeste],
        gameUpdates: ['hollow', 'celeste']
      })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Update Celeste' }))
    await waitFor(() =>
      expect(mockUpdateGame).toHaveBeenCalledWith(
        expect.objectContaining({ appName: 'celeste' })
      )
    )

    rerenderModal({
      context: makeContext({
        library: [hollow, celeste],
        gameUpdates: ['hollow']
      }),
      finished: [
        {
          ...queueElement('celeste', 'gog'),
          status: 'error',
          endTime: 2000
        }
      ]
    })

    expect(screen.getByText('Failed')).toBeTruthy()
    const retry = screen.getByRole('button', { name: 'Update Celeste' })
    expect(retry.hasAttribute('disabled')).toBe(false)

    now.mockReturnValue(3000)
    fireEvent.click(retry)
    await waitFor(() => expect(mockUpdateGame).toHaveBeenCalledTimes(2))
    now.mockRestore()
  })
})
