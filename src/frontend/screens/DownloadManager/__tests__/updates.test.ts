import type { DMQueueElement, GameInfo, GameStatus, Runner } from 'common/types'
import { getPendingUpdates } from 'frontend/helpers/pendingUpdates'
import {
  buildUpdateRows,
  getRowSizeBytes,
  getUpdateSizeKey,
  isActionableRow,
  validUpdateSizeBytes,
  type StartedUpdate,
  type UpdateRow
} from '../updates'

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

function status(
  appName: string,
  value: GameStatus['status'],
  runner?: Runner
): GameStatus {
  return { appName, status: value, runner }
}

describe('getPendingUpdates', () => {
  it('keeps only installed, non-DLC games whose runner supports updates', () => {
    const library = [
      game({ app_name: 'installed', title: 'Installed' }),
      game({ app_name: 'not-installed', is_installed: false }),
      game({
        app_name: 'dlc',
        install: { is_dlc: true }
      }),
      game({ app_name: 'sideload', runner: 'sideload' }),
      game({ app_name: 'zoom', runner: 'zoom' })
    ]

    const pending = getPendingUpdates({
      gameUpdates: [
        'installed',
        'not-installed',
        'dlc',
        'sideload',
        'zoom',
        'missing'
      ],
      libraries: [library],
      queueElements: [],
      libraryStatus: []
    })

    expect(pending.map((item) => item.app_name)).toEqual(['installed'])
  })

  it('dedupes repeated appNames and prefers the runner already in the queue', () => {
    const library = [
      game({ app_name: 'same', runner: 'legendary', title: 'Epic copy' }),
      game({ app_name: 'same', runner: 'gog', title: 'GOG copy' })
    ]

    const pending = getPendingUpdates({
      gameUpdates: ['same', 'same'],
      libraries: [library],
      queueElements: [],
      libraryStatus: [status('same', 'queued')]
    })
    expect(pending).toHaveLength(0)

    const allRows = buildUpdateRows({
      gameUpdates: ['same'],
      libraries: [library],
      queueElements: [],
      queueState: 'idle',
      libraryStatus: [status('same', 'queued')],
      startedUpdates: {},
      finished: []
    })
    expect(allRows).toHaveLength(1)
    expect(allRows[0].game.runner).toBe('legendary')
  })

  it('matches queue and status entries by runner+appName to avoid cross-store collisions', () => {
    const library = [
      game({ app_name: 'same', runner: 'legendary', title: 'Epic copy' })
    ]

    const pendingWithGogQueue = getPendingUpdates({
      gameUpdates: ['same'],
      libraries: [library],
      queueElements: [queueElement('same', 'gog')],
      libraryStatus: []
    })
    expect(pendingWithGogQueue.map((item) => item.runner)).toEqual([
      'legendary'
    ])

    const pendingWithGogStatus = getPendingUpdates({
      gameUpdates: ['same'],
      libraries: [library],
      queueElements: [],
      libraryStatus: [status('same', 'queued', 'gog')]
    })
    expect(pendingWithGogStatus.map((item) => item.runner)).toEqual([
      'legendary'
    ])

    const pendingWithOwnerStatus = getPendingUpdates({
      gameUpdates: ['same'],
      libraries: [library],
      queueElements: [],
      libraryStatus: [status('same', 'queued', 'legendary')]
    })
    expect(pendingWithOwnerStatus).toHaveLength(0)

    // When the status has no runner available, fall back to appName matching.
    const pendingWithRunnerlessStatus = getPendingUpdates({
      gameUpdates: ['same'],
      libraries: [library],
      queueElements: [],
      libraryStatus: [status('same', 'queued')]
    })
    expect(pendingWithRunnerlessStatus).toHaveLength(0)
  })

  it('excludes games already in the queue or with an active library status', () => {
    const library = [
      game({ app_name: 'queued' }),
      game({ app_name: 'updating' }),
      game({ app_name: 'installing' }),
      game({ app_name: 'moving' }),
      game({ app_name: 'free' })
    ]

    const pending = getPendingUpdates({
      gameUpdates: ['queued', 'updating', 'installing', 'moving', 'free'],
      libraries: [library],
      queueElements: [queueElement('queued')],
      libraryStatus: [
        status('updating', 'updating'),
        status('installing', 'installing'),
        status('moving', 'moving')
      ]
    })

    expect(pending.map((item) => item.app_name)).toEqual(['free'])
  })
})

describe('validUpdateSizeBytes', () => {
  it('accepts only finite positive numbers', () => {
    expect(validUpdateSizeBytes(1)).toBe(true)
    expect(validUpdateSizeBytes(1024)).toBe(true)
    expect(validUpdateSizeBytes(0)).toBe(false)
    expect(validUpdateSizeBytes(-5)).toBe(false)
    expect(validUpdateSizeBytes(Number.NaN)).toBe(false)
    expect(validUpdateSizeBytes(Number.POSITIVE_INFINITY)).toBe(false)
    expect(validUpdateSizeBytes(undefined)).toBe(false)
    expect(validUpdateSizeBytes(null)).toBe(false)
    expect(validUpdateSizeBytes('1024')).toBe(false)
  })
})

describe('getRowSizeBytes', () => {
  const baseRow = (overrides: Partial<UpdateRow> = {}): UpdateRow => ({
    key: 'hollow',
    game: game({ app_name: 'hollow', runner: 'gog' }),
    title: 'Hollow',
    state: 'available',
    isCurrent: false,
    ...overrides
  })

  it('prefers the queue sizeBytes when valid', () => {
    const row = baseRow({
      state: 'queued',
      queueElement: {
        ...queueElement('hollow', 'gog'),
        params: {
          ...queueElement('hollow', 'gog').params,
          sizeBytes: 2048
        }
      }
    })
    const cache = { [getUpdateSizeKey(row.game)]: 4096 }
    expect(getRowSizeBytes(row, cache)).toBe(2048)
  })

  it('ignores invalid queue sizeBytes and falls back to the cache', () => {
    const queue = queueElement('hollow', 'gog')
    const row = baseRow({
      state: 'failed',
      queueElement: {
        ...queue,
        params: { ...queue.params, sizeBytes: 0 }
      }
    })
    expect(getRowSizeBytes(row, {})).toBeUndefined()
    expect(
      getRowSizeBytes(row, { [getUpdateSizeKey(row.game)]: 4096 })
    ).toBe(4096)
  })

  it('returns undefined for missing or invalid cached values', () => {
    const row = baseRow()
    expect(getRowSizeBytes(row, {})).toBeUndefined()
    expect(
      getRowSizeBytes(row, { [getUpdateSizeKey(row.game)]: Number.NaN })
    ).toBeUndefined()
    expect(
      getRowSizeBytes(row, { [getUpdateSizeKey(row.game)]: 0 })
    ).toBeUndefined()
  })

  it('never reads install_size_bytes or install_size', () => {
    const row = baseRow({
      game: game({
        app_name: 'hollow',
        runner: 'gog',
        install: { install_size_bytes: 999999, install_size: '900000' }
      })
    })
    expect(getRowSizeBytes(row, {})).toBeUndefined()
  })
})

describe('buildUpdateRows', () => {
  const library = [
    game({ app_name: 'hollow', title: 'Hollow Knight', runner: 'legendary' }),
    game({
      app_name: 'celeste',
      title: 'Celeste',
      runner: 'gog',
      overrides: { title: 'Celeste (Override)' }
    }),
    game({ app_name: 'hades', title: 'Hades', runner: 'steam' })
  ]

  it('sorts A to Z using overrides.title when present', () => {
    const rows = buildUpdateRows({
      gameUpdates: ['hollow', 'hades', 'celeste'],
      libraries: [library],
      queueElements: [],
      queueState: 'idle',
      libraryStatus: [],
      startedUpdates: {},
      finished: [],
      locale: 'en'
    })

    expect(rows.map((row) => row.title)).toEqual([
      'Celeste (Override)',
      'Hades',
      'Hollow Knight'
    ])
    expect(rows.every((row) => row.state === 'available')).toBe(true)
    expect(rows.filter(isActionableRow)).toHaveLength(3)
  })

  it('maps queue and library states to inline rows', () => {
    const rows = buildUpdateRows({
      gameUpdates: ['hollow', 'celeste', 'hades'],
      libraries: [library],
      queueElements: [
        queueElement('hollow', 'legendary'),
        queueElement('celeste', 'gog', { pausedAt: 123 })
      ],
      queueState: 'running',
      libraryStatus: [status('hades', 'queued')],
      startedUpdates: {},
      finished: []
    })

    expect(
      rows.map(({ key, state, isCurrent }) => ({ key, state, isCurrent }))
    ).toEqual([
      { key: 'celeste', state: 'paused', isCurrent: false },
      { key: 'hades', state: 'queued', isCurrent: false },
      { key: 'hollow', state: 'updating', isCurrent: true }
    ])
  })

  it('treats the current item as paused when the queue is paused/idle', () => {
    const rows = buildUpdateRows({
      gameUpdates: ['hollow'],
      libraries: [library],
      queueElements: [queueElement('hollow')],
      queueState: 'paused',
      libraryStatus: [],
      startedUpdates: {},
      finished: []
    })

    expect(rows[0]).toMatchObject({ state: 'paused', isCurrent: true })
  })

  it('pins a failed update started in the modal and clears it on success', () => {
    const started: Record<string, StartedUpdate> = {
      hollow: { game: library[0], startedAt: 1000 }
    }
    const failedFinished = [
      { ...queueElement('hollow'), status: 'error' as const, endTime: 2000 }
    ]

    const failedRows = buildUpdateRows({
      gameUpdates: [],
      libraries: [library],
      queueElements: [],
      queueState: 'idle',
      libraryStatus: [],
      startedUpdates: started,
      finished: failedFinished
    })

    expect(failedRows).toHaveLength(1)
    expect(failedRows[0]).toMatchObject({
      key: 'hollow',
      state: 'failed',
      title: 'Hollow Knight'
    })
    expect(isActionableRow(failedRows[0])).toBe(true)

    const doneRows = buildUpdateRows({
      gameUpdates: [],
      libraries: [library],
      queueElements: [],
      queueState: 'idle',
      libraryStatus: [],
      startedUpdates: started,
      finished: [
        { ...queueElement('hollow'), status: 'done' as const, endTime: 2000 }
      ]
    })
    expect(doneRows).toHaveLength(0)
  })

  it('keeps a started update queued when the promise resolves before the store syncs', () => {
    const rows = buildUpdateRows({
      gameUpdates: ['hollow'],
      libraries: [library],
      queueElements: [],
      queueState: 'idle',
      libraryStatus: [],
      startedUpdates: {
        hollow: { game: library[0], startedAt: 1000 }
      },
      finished: []
    })

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ key: 'hollow', state: 'queued' })
    expect(isActionableRow(rows[0])).toBe(false)
  })

  it('does not confuse an update for the same appName from another runner', () => {
    const epicOnly = [
      game({ app_name: 'same', runner: 'legendary', title: 'Epic copy' })
    ]
    const gogQueue = [queueElement('same', 'gog')]

    const queuedRows = buildUpdateRows({
      gameUpdates: ['same'],
      libraries: [epicOnly],
      queueElements: gogQueue,
      queueState: 'running',
      libraryStatus: [],
      startedUpdates: {},
      finished: []
    })
    expect(queuedRows).toHaveLength(1)
    expect(queuedRows[0].game.runner).toBe('legendary')
    expect(queuedRows[0]).toMatchObject({ state: 'available' })
    expect(isActionableRow(queuedRows[0])).toBe(true)

    const statusRows = buildUpdateRows({
      gameUpdates: ['same'],
      libraries: [epicOnly],
      queueElements: [],
      queueState: 'idle',
      libraryStatus: [status('same', 'queued', 'gog')],
      startedUpdates: {},
      finished: []
    })
    expect(statusRows[0]).toMatchObject({ state: 'available' })

    const finishedRows = buildUpdateRows({
      gameUpdates: [],
      libraries: [epicOnly],
      queueElements: [],
      queueState: 'idle',
      libraryStatus: [],
      startedUpdates: {
        same: { game: epicOnly[0], startedAt: 1000 }
      },
      finished: [
        {
          ...queueElement('same', 'gog'),
          status: 'done' as const,
          endTime: 2000
        }
      ]
    })
    expect(finishedRows).toHaveLength(1)
    expect(finishedRows[0]).toMatchObject({ state: 'queued' })
    expect(isActionableRow(finishedRows[0])).toBe(false)
  })

  it('keeps an unresolved session update non-actionable until the finished list catches up', () => {
    const rows = buildUpdateRows({
      gameUpdates: [],
      libraries: [library],
      queueElements: [],
      queueState: 'idle',
      libraryStatus: [],
      startedUpdates: {
        hollow: { game: library[0], startedAt: 1000 }
      },
      finished: []
    })

    expect(rows).toHaveLength(1)
    expect(rows[0].state).toBe('queued')
    expect(isActionableRow(rows[0])).toBe(false)
  })
})
