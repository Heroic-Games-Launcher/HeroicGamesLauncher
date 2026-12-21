/**
 * @jest-environment jsdom
 */
import {
  act,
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
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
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

const mockGetInstallInfo = jest.fn<
  Promise<{ manifest?: { download_size?: number } } | null>,
  [string, string, string]
>()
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
    )[runner] ?? other,
  getInstallInfo: (appName: string, runner: string, platform: string) =>
    mockGetInstallInfo(appName, runner, platform)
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
  runner: 'gog',
  install: { platform: 'windows' }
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

function getMeta(row: HTMLElement = screen.getAllByRole('listitem')[0]) {
  const meta = row.querySelector<HTMLElement>('.UpdateRow__store')
  if (!meta) throw new Error('missing UpdateRow meta')
  return meta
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
  mockGetInstallInfo.mockReset()
})

afterEach(() => {
  useDisplayUnits.getState().setUnits('mib')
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
    expect(getMeta(rows[0]).textContent).toBe('Estimate Size · GOG')
    expect(getMeta(rows[2]).textContent).toBe('Estimate Size · Epic Games')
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

  describe('update size', () => {
    const sizeHint =
      'Full package size for the latest version; the actual update may download less.'

    it('opens with zero getInstallInfo calls, store + Estimate Size meta and no total in the header', () => {
      renderModal({
        context: makeContext({
          library: [hollow, celeste, hades],
          gameUpdates: ['hollow', 'celeste', 'hades']
        })
      })

      expect(mockGetInstallInfo).not.toHaveBeenCalled()
      const rows = screen.getAllByRole('listitem')
      expect(getMeta(rows[0]).textContent).toBe('Estimate Size · GOG')
      expect(getMeta(rows[1]).textContent).toBe('Estimate Size · Steam')
      expect(getMeta(rows[2]).textContent).toBe('Estimate Size · Epic Games')
      const celesteButton = screen.getByRole('button', {
        name: 'Estimate Size for Celeste'
      })
      expect(celesteButton.textContent).toBe('Estimate Size')
      const celesteMeta = getMeta(rows[0])
      expect(celesteMeta.firstElementChild).toBe(celesteButton)
      expect(celesteMeta.textContent?.endsWith(' · GOG')).toBe(true)
      expect(celesteMeta.getAttribute('title')).toBe(sizeHint)
      expect(screen.getByText('3 games').textContent).toBe('3 games')
    })

    it('checks size on demand once, shows Checking… with aria state and focuses Update on success', async () => {
      let resolveInfo: (value: {
        manifest: { download_size: number }
      }) => void = () => undefined
      mockGetInstallInfo.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveInfo = resolve
          })
      )
      renderModal({
        context: makeContext({
          library: [hollow, celeste, hades],
          gameUpdates: ['hollow', 'celeste', 'hades']
        })
      })

      const showSize = screen.getByRole('button', {
        name: 'Estimate Size for Celeste'
      })
      showSize.focus()
      fireEvent.click(showSize)
      fireEvent.click(showSize)

      expect(mockGetInstallInfo).toHaveBeenCalledTimes(1)
      expect(mockGetInstallInfo).toHaveBeenCalledWith(
        'celeste',
        'gog',
        'windows'
      )
      expect(
        screen.getByRole('button', {
          name: 'Checking download size for Celeste'
        }).textContent
      ).toBe('Checking…')
      const checking = screen.getByRole('button', {
        name: 'Checking download size for Celeste'
      })
      expect(checking.getAttribute('aria-disabled')).toBe('true')
      expect(checking.getAttribute('aria-busy')).toBe('true')
      expect(document.activeElement).toBe(checking)
      expect(getMeta().textContent).toBe('Checking… · GOG')
      expect(getMeta().getAttribute('title')).toBe(sizeHint)
      expect(getMeta().firstElementChild).toBe(checking)

      await act(() => {
        resolveInfo({ manifest: { download_size: 1.2 * 1024 ** 3 } })
        return Promise.resolve()
      })

      await waitFor(() =>
        expect(getMeta().textContent).toBe('Download size 1.2\u00A0GiB · GOG')
      )
      expect(mockGetInstallInfo).toHaveBeenCalledTimes(1)
      expect(
        screen.queryByRole('button', {
          name: 'Estimate Size for Celeste'
        })
      ).toBeNull()
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Update Celeste' })
      )
      const meta = getMeta()
      expect(meta.getAttribute('title')).toBe(sizeHint)
    })

    it('keeps focus where the user moved it when the size lookup resolves', async () => {
      let resolveInfo: (value: {
        manifest: { download_size: number }
      }) => void = () => undefined
      mockGetInstallInfo.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveInfo = resolve
          })
      )
      renderModal({
        context: makeContext({
          library: [celeste],
          gameUpdates: ['celeste']
        })
      })

      const showSize = screen.getByRole('button', {
        name: 'Estimate Size for Celeste'
      })
      showSize.focus()
      fireEvent.click(showSize)

      const close = screen.getByRole('button', { name: 'Close' })
      close.focus()
      expect(document.activeElement).toBe(close)

      await act(() => {
        resolveInfo({ manifest: { download_size: 1024 ** 3 } })
        return Promise.resolve()
      })

      await waitFor(() =>
        expect(getMeta().textContent).toBe('Download size 1\u00A0GiB · GOG')
      )
      expect(document.activeElement).toBe(close)
      expect(document.activeElement).not.toBe(
        screen.getByRole('button', { name: 'Update Celeste' })
      )
    })

    it('silently returns to Estimate Size on failure, ignores clicks while checking and allows retry', async () => {
      let rejectInfo: (error: Error) => void = () => undefined
      mockGetInstallInfo
        .mockImplementationOnce(
          () =>
            new Promise((_resolve, reject) => {
              rejectInfo = reject
            })
        )
        .mockResolvedValueOnce({ manifest: { download_size: 1024 ** 3 } })
      const consoleError = jest.spyOn(console, 'error').mockImplementation()
      renderModal({
        context: makeContext({
          library: [celeste],
          gameUpdates: ['celeste']
        })
      })

      const showSize = screen.getByRole('button', {
        name: 'Estimate Size for Celeste'
      })
      showSize.focus()
      fireEvent.click(showSize)
      fireEvent.click(showSize)
      expect(mockGetInstallInfo).toHaveBeenCalledTimes(1)

      await act(() => {
        rejectInfo(new Error('offline'))
        return Promise.resolve()
      })

      await waitFor(() =>
        expect(
          screen.getByRole('button', {
            name: 'Estimate Size for Celeste'
          }).textContent
        ).toBe('Estimate Size')
      )
      const retry = screen.getByRole('button', {
        name: 'Estimate Size for Celeste'
      })
      expect(retry.getAttribute('aria-disabled')).toBeNull()
      expect(retry.getAttribute('aria-busy')).toBeNull()
      expect(document.activeElement).toBe(retry)
      expect(consoleError).not.toHaveBeenCalled()

      fireEvent.click(retry)
      await waitFor(() =>
        expect(getMeta().textContent).toBe('Download size 1\u00A0GiB · GOG')
      )
      expect(mockGetInstallInfo).toHaveBeenCalledTimes(2)
      consoleError.mockRestore()
    })

    it('silently ignores null, zero and NaN download sizes', async () => {
      mockGetInstallInfo
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ manifest: { download_size: 0 } })
        .mockResolvedValueOnce({ manifest: { download_size: Number.NaN } })
      renderModal({
        context: makeContext({
          library: [celeste],
          gameUpdates: ['celeste']
        })
      })

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const button = screen.getByRole('button', {
          name: 'Estimate Size for Celeste'
        })
        fireEvent.click(button)
        await waitFor(() =>
          expect(
            screen
              .getByRole('button', {
                name: 'Estimate Size for Celeste'
              })
              .getAttribute('aria-disabled')
          ).toBeNull()
        )
        expect(getMeta().textContent).toBe('Estimate Size · GOG')
      }
      expect(mockGetInstallInfo).toHaveBeenCalledTimes(3)
    })

    it('ignores a late lookup result after the modal closes', async () => {
      let resolveInfo: (value: {
        manifest: { download_size: number }
      }) => void = () => undefined
      mockGetInstallInfo.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveInfo = resolve
          })
      )
      const consoleError = jest.spyOn(console, 'error').mockImplementation()
      const { unmount } = renderModal({
        context: makeContext({
          library: [celeste],
          gameUpdates: ['celeste']
        })
      })

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Estimate Size for Celeste'
        })
      )
      unmount()
      await act(() => {
        resolveInfo({ manifest: { download_size: 1024 ** 3 } })
        return Promise.resolve()
      })
      expect(consoleError).not.toHaveBeenCalled()
      consoleError.mockRestore()
    })

    it('shows queue sizeBytes without any lookup and retains it when the row fails', async () => {
      const now = jest.spyOn(Date, 'now').mockReturnValue(1000)
      const sizedQueue = queueElement('celeste', 'gog')
      sizedQueue.params.sizeBytes = 5 * 1024 ** 3
      const { rerenderModal } = renderModal({
        context: makeContext({
          library: [hollow, celeste],
          gameUpdates: ['hollow', 'celeste']
        })
      })

      fireEvent.click(screen.getByRole('button', { name: 'Update Celeste' }))
      await waitFor(() => expect(mockUpdateGame).toHaveBeenCalledTimes(1))

      rerenderModal({
        context: makeContext({
          library: [hollow, celeste],
          gameUpdates: ['hollow', 'celeste']
        }),
        queueElements: [sizedQueue],
        queueState: 'running'
      })
      expect(getMeta().textContent).toBe('Download size 5\u00A0GiB · GOG')
      expect(
        screen.queryByRole('button', {
          name: 'Estimate Size for Celeste'
        })
      ).toBeNull()
      expect(mockGetInstallInfo).not.toHaveBeenCalled()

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
      expect(getMeta().textContent).toBe('Download size 5\u00A0GiB · GOG')
      expect(
        screen.queryByRole('button', {
          name: 'Estimate Size for Celeste'
        })
      ).toBeNull()
      expect(mockGetInstallInfo).not.toHaveBeenCalled()
      now.mockRestore()
    })

    it('formats sizes with the display units and offers Estimate Size for queued rows without sizeBytes', () => {
      useDisplayUnits.getState().setUnits('mb')
      const sizedQueue = queueElement('hollow', 'legendary')
      sizedQueue.params.sizeBytes = 1_500_000_000
      const unsizedQueue = queueElement('celeste', 'gog')
      renderModal({
        context: makeContext({
          library: [hollow, celeste],
          gameUpdates: ['hollow', 'celeste']
        }),
        queueElements: [sizedQueue, unsizedQueue],
        queueState: 'running'
      })

      const rows = screen.getAllByRole('listitem')
      expect(getMeta(rows[0]).textContent).toBe('Estimate Size · GOG')
      expect(getMeta(rows[1]).textContent).toBe(
        'Download size 1.5\u00A0GB · Epic Games'
      )
      expect(
        screen.getByRole('button', { name: 'Estimate Size for Celeste' })
      ).toBeTruthy()
    })

    it('skips Estimate Size for EA and Ubisoft managed games', () => {
      const eaGame = game({
        app_name: 'ea-game',
        title: 'EA Game',
        isEAManaged: true
      })
      const ubisoftGame = game({
        app_name: 'ubisoft-game',
        title: 'Ubisoft Game',
        isUbisoftManaged: true
      })
      renderModal({
        context: makeContext({
          library: [eaGame, ubisoftGame],
          gameUpdates: ['ea-game', 'ubisoft-game']
        })
      })

      const rows = screen.getAllByRole('listitem')
      expect(rows).toHaveLength(2)
      for (const row of rows) {
        expect(row.querySelector('.UpdateRow__store')?.textContent).toBe(
          'Epic Games'
        )
        expect(getMeta(row).getAttribute('title')).toBeNull()
      }
      expect(screen.queryByRole('button', { name: /Estimate Size/ })).toBeNull()
      expect(mockGetInstallInfo).not.toHaveBeenCalled()
    })
  })
})
