import Store from 'electron-store'
import { resolveStoreCwd } from 'backend/electron_store'
import type { DMQueueElement, DMStatus } from 'common/types'

jest.mock('../utils', () => ({
  installQueueElement: jest.fn(),
  updateQueueElement: jest.fn()
}))
jest.mock('../../utils', () => ({
  getFileSize: () => '1 GB',
  removeFolder: jest.fn(),
  sendGameStatusUpdate: jest.fn()
}))
jest.mock('../../ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('../../dialog/dialog', () => ({ notify: jest.fn() }))
jest.mock('backend/utils/aborthandler/aborthandler', () => ({
  callAbortController: jest.fn()
}))
jest.mock('backend/storeManagers/gog/redist', () => ({
  createRedistDMQueueElement: jest.fn()
}))
jest.mock('backend/storeManagers/gog/constants', () => ({
  gogRedistPath: '/nonexistent'
}))
jest.mock('backend/storeManagers/steam/backlog', () => ({
  forgetSteamInstall: jest.fn(async () => Promise.resolve()),
  pruneSteamBacklog: jest.fn(async () => Promise.resolve())
}))
jest.mock('backend/online_monitor', () => ({ onConnectivityChange: jest.fn() }))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { DownloadManager: 'DownloadManager' }
}))
jest.mock('backend/storeManagers', () => {
  const game = {
    getGameInfo: () => ({ title: 'Game', folder_name: 'game' }),
    stop: jest.fn()
  }
  const manager = {
    getGameInfo: () => ({}),
    getInstallInfo: jest.fn(async () => Promise.resolve(undefined)),
    getGame: () => game
  }
  const gogManager = {
    getGameInfo: () => ({}),
    getInstallInfo: jest.fn(async () =>
      Promise.resolve({ manifest: { dependencies: ['ISI'] } })
    ),
    getGame: () => game
  }
  return { libraryManagerMap: { steam: manager, gog: gogManager } }
})

type Utils = typeof import('../utils')
type Backlog = typeof import('backend/storeManagers/steam/backlog')
type Redist = typeof import('backend/storeManagers/gog/redist')
let install: jest.MockedFunction<Utils['installQueueElement']>
let update: jest.MockedFunction<Utils['updateQueueElement']>
let forget: jest.MockedFunction<Backlog['forgetSteamInstall']>
let createRedist: jest.MockedFunction<Redist['createRedistDMQueueElement']>

// One open install per app.
const pending = new Map<string, (status: DMStatus) => void>()

function element(
  appName: string,
  type: DMQueueElement['type'] = 'install',
  runner = 'steam',
  platformToInstall = 'linux'
): DMQueueElement {
  return {
    type,
    params: {
      appName,
      runner,
      path: '/games',
      platformToInstall,
      gameInfo: { title: appName }
    } as DMQueueElement['params'],
    addToQueueTime: Date.now(),
    startTime: 0,
    endTime: 0
  }
}

const flush = async () => new Promise((resolve) => setImmediate(resolve))

type Queue = typeof import('../downloadqueue')
let dm: Queue

beforeEach(async () => {
  new Store({
    cwd: resolveStoreCwd('downloadManager', 'store'),
    name: 'download-manager'
  }).clear()
  pending.clear()
  jest.resetModules()
  // Fresh registry: refetch the mocks.
  const utils = await import('../utils')
  install = utils.installQueueElement as typeof install
  update = utils.updateQueueElement as typeof update
  forget = (await import('backend/storeManagers/steam/backlog'))
    .forgetSteamInstall as typeof forget
  createRedist = (await import('backend/storeManagers/gog/redist'))
    .createRedistDMQueueElement as typeof createRedist
  const run = async (params: { appName: string }) =>
    new Promise<{ status: DMStatus }>((resolve) =>
      pending.set(params.appName, (status) => resolve({ status }))
    )
  install.mockImplementation(run)
  update.mockImplementation(run)
  createRedist.mockImplementation(() =>
    element('gog-redist', 'update', 'gog', 'windows')
  )
  dm = await import('../downloadqueue')
})

const queued = () =>
  dm.getQueueInformation().elements.map((e) => e.params.appName)

async function pauseFirstDownload() {
  await dm.addToQueue(element('paused'))
  await flush()
  dm.pauseCurrentDownload()
  pending.get('paused')!('abort')
  await flush()
  expect(dm.isPaused()).toBe(true)
}

describe('update capability', () => {
  it('never queues an update for a store without an update flow', async () => {
    await dm.addToQueue(element('zoom-game', 'update', 'zoom'), {
      userStarted: true
    })
    await flush()

    expect(queued()).toEqual([])
    expect(update).not.toHaveBeenCalled()
  })
})

describe('starting a download while one is paused', () => {
  it('starts the new one and queues the paused one', async () => {
    await pauseFirstDownload()

    await dm.addToQueue(element('new'), { userStarted: true })
    await flush()

    expect(queued()).toEqual(['new', 'paused'])
    expect(dm.getQueueInformation().elements[1].pausedAt).toBeDefined()
    expect(dm.isRunning()).toBe(true)
    expect(install).toHaveBeenLastCalledWith(
      expect.objectContaining({ appName: 'new' })
    )
  })

  it('resumes the paused one after the new one finishes', async () => {
    await pauseFirstDownload()
    await dm.addToQueue(element('new'), { userStarted: true })
    await flush()

    pending.get('new')!('done')
    await flush()

    expect(queued()).toEqual(['paused'])
    expect(dm.getQueueInformation().elements[0].pausedAt).toBeUndefined()
    expect(install).toHaveBeenLastCalledWith(
      expect.objectContaining({ appName: 'paused' })
    )
  })

  it('cancels the queued paused game and its files', async () => {
    await pauseFirstDownload()
    await dm.addToQueue(element('new'), { userStarted: true })
    await flush()

    dm.cancelQueuedDownload('paused', true)

    expect(queued()).toEqual(['new'])
    expect(forget).toHaveBeenCalledWith('paused', true)
    expect(dm.isRunning()).toBe(true)
  })

  it('still appends while a download runs', async () => {
    await dm.addToQueue(element('first'))
    await flush()
    await dm.addToQueue(element('second'))

    expect(queued()).toEqual(['first', 'second'])
    expect(dm.getQueueInformation().elements[1].pausedAt).toBeUndefined()
  })
})

describe('auto-updates', () => {
  it('queue behind a paused download instead of replacing it', async () => {
    await pauseFirstDownload()

    // autoUpdate adds without awaiting.
    await Promise.all([
      dm.addToQueue(element('a', 'update')),
      dm.addToQueue(element('b', 'update')),
      dm.addToQueue(element('c', 'update'))
    ])

    expect(queued()).toEqual(['paused', 'a', 'b', 'c'])
    expect(dm.isPaused()).toBe(true)
    expect(
      dm.getQueueInformation().elements.filter((e) => e.pausedAt)
    ).toHaveLength(0)
  })

  it('keep user downloads in start order when added together', async () => {
    await pauseFirstDownload()

    await Promise.all([
      dm.addToQueue(element('x'), { userStarted: true }),
      dm.addToQueue(element('y'), { userStarted: true })
    ])
    await flush()

    expect(queued()).toEqual(['x', 'paused', 'y'])
    expect(
      dm.getQueueInformation().elements.map((e) => Boolean(e.pausedAt))
    ).toEqual([false, true, false])
  })

  it('remember a failed update until the user retries', async () => {
    await dm.addToQueue(element('rust', 'update'))
    await flush()
    pending.get('rust')!('error')
    await flush()

    expect(dm.hasFailedUpdate('rust', 'steam')).toBe(true)

    await dm.addToQueue(element('rust', 'update'), { userStarted: true })
    expect(dm.hasFailedUpdate('rust', 'steam')).toBe(false)
  })
})

describe('a download a backend runs itself', () => {
  it('is the current element until it finishes, then history', async () => {
    const finish = dm.trackExternalDownload(element('factorio'))!
    await flush()

    expect(queued()).toEqual(['factorio'])
    expect(dm.isRunning()).toBe(true)
    // The queue never starts its own install for it
    expect(install).not.toHaveBeenCalled()

    await finish('done')

    expect(queued()).toEqual([])
    expect(dm.getQueueInformation().finished).toEqual([
      expect.objectContaining({
        status: 'done',
        params: expect.objectContaining({ appName: 'factorio' })
      })
    ])
  })

  it('goes to history when it ends while waiting behind another', async () => {
    await dm.addToQueue(element('other'))
    await flush()
    const finish = dm.trackExternalDownload(element('factorio'))!
    await flush()
    expect(queued()).toEqual(['other', 'factorio'])

    await finish('error')

    expect(queued()).toEqual(['other'])
    expect(dm.getQueueInformation().finished).toEqual([
      expect.objectContaining({ status: 'error' })
    ])
    expect(dm.isRunning()).toBe(true)
  })

  it('resumes as a normal install after a pause', async () => {
    const finish = dm.trackExternalDownload(element('factorio'))!
    await flush()
    dm.pauseCurrentDownload()
    await finish('abort')
    await flush()

    expect(dm.isPaused()).toBe(true)
    expect(queued()).toEqual(['factorio'])

    await dm.resumeCurrentDownload()
    await flush()
    expect(install).toHaveBeenLastCalledWith(
      expect.objectContaining({ appName: 'factorio' })
    )
  })

  it('refuses a second one while the first is pending', async () => {
    const first = dm.trackExternalDownload(element('factorio'))!
    await flush()

    expect(dm.trackExternalDownload(element('factorio'))).toBeUndefined()

    await dm.addToQueue(element('next'))
    await first('done')
    await flush()
    // The queue moved on
    expect(queued()).toEqual(['next'])
    expect(install).toHaveBeenLastCalledWith(
      expect.objectContaining({ appName: 'next' })
    )
  })

  it('leaves a queued install or update of the game alone', async () => {
    await dm.addToQueue(element('other'))
    await dm.addToQueue(element('factorio', 'update'))
    await flush()

    expect(dm.trackExternalDownload(element('factorio'))).toBeUndefined()

    pending.get('other')!('done')
    await flush()
    // The real update still runs
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({ appName: 'factorio' })
    )
  })

  it('keeps a cancelled one out of the history', async () => {
    const { callAbortController } =
      await import('backend/utils/aborthandler/aborthandler')
    await dm.addToQueue(element('other'))
    await flush()
    const finish = dm.trackExternalDownload(element('factorio'))!
    await flush()

    dm.cancelQueuedDownload('factorio')
    expect(callAbortController).toHaveBeenCalledWith('factorio')
    await finish('abort')

    expect(queued()).toEqual(['other'])
    expect(dm.getQueueInformation().finished).toEqual([])
  })

  it('does not stall the queue when cancelled while running', async () => {
    const finish = dm.trackExternalDownload(element('factorio'))!
    await flush()
    await dm.addToQueue(element('next'))

    dm.cancelCurrentDownload({})
    await finish('abort')
    await flush()

    expect(install).toHaveBeenLastCalledWith(
      expect.objectContaining({ appName: 'next' })
    )
  })
})

describe('reordering the queue', () => {
  beforeEach(async () => {
    await dm.addToQueue(element('running'))
    await flush()
    await dm.addToQueue(element('a'))
    await dm.addToQueue(element('b'))
    await dm.addToQueue(element('c'))
    await flush()
    expect(queued()).toEqual(['running', 'a', 'b', 'c'])
  })

  it('moves an item before its target', () => {
    dm.moveQueueItem('c', 'b', 'before')

    expect(queued()).toEqual(['running', 'a', 'c', 'b'])
  })

  it('moves an item after its target', () => {
    dm.moveQueueItem('a', 'c', 'after')

    expect(queued()).toEqual(['running', 'b', 'c', 'a'])
  })

  it('never moves the running download', () => {
    dm.moveQueueItem('running', 'a', 'after')

    expect(queued()).toEqual(['running', 'a', 'b', 'c'])
  })

  it('never puts a queued item ahead of the running one', () => {
    dm.moveQueueItem('a', 'running', 'before')

    expect(queued()).toEqual(['running', 'a', 'b', 'c'])
  })

  it('ignores a target that is no longer queued', () => {
    dm.moveQueueItem('a', 'missing', 'after')

    expect(queued()).toEqual(['running', 'a', 'b', 'c'])
  })
})

describe('GOG redistributables', () => {
  it('queues the redist only once for several games', async () => {
    await dm.addToQueue(element('gog-game-1', 'install', 'gog', 'windows'))
    await dm.addToQueue(element('gog-game-2', 'install', 'gog', 'windows'))
    await dm.addToQueue(element('gog-game-3', 'install', 'gog', 'windows'))
    await flush()

    expect(queued()).toEqual([
      'gog-redist',
      'gog-game-1',
      'gog-game-2',
      'gog-game-3'
    ])
  })

  it('drops duplicated redist entries left in the queue', async () => {
    const { default: Store } = await import('electron-store')
    new Store({
      cwd: resolveStoreCwd('downloadManager', 'store'),
      name: 'download-manager'
    }).set('queue', [
      element('gog-redist', 'update', 'gog', 'windows'),
      element('gog-game', 'install', 'gog', 'windows'),
      element('gog-redist', 'update', 'gog', 'windows')
    ])

    expect(queued()).toEqual(['gog-redist', 'gog-game'])
  })
})

describe('cancelling the current download', () => {
  it('deletes the files of a running download', async () => {
    await dm.addToQueue(element('running'))
    await flush()

    dm.cancelCurrentDownload({ removeDownloaded: true })

    expect(forget).toHaveBeenCalledWith('running', true)

    pending.get('running')!('abort')
    await flush()
  })

  it('keeps the files of a download that already finished', async () => {
    await dm.addToQueue(element('finished'))
    await flush()
    pending.get('finished')!('done')
    await flush()

    dm.cancelCurrentDownload({ removeDownloaded: true })

    expect(forget).not.toHaveBeenCalled()
  })
})

describe('queue size bookkeeping', () => {
  const sizeBytesFor = (appName: string) =>
    dm
      .getQueueInformation()
      .elements.find((entry) => entry.params.appName === appName)?.params
      .sizeBytes

  it('stores the numeric download size for the row', async () => {
    const { libraryManagerMap } = await import('backend/storeManagers')
    jest
      .mocked(libraryManagerMap.steam.getInstallInfo)
      .mockResolvedValueOnce({ manifest: { download_size: 123456 } } as never)

    await dm.addToQueue(element('sized'))
    await flush()

    const item = dm
      .getQueueInformation()
      .elements.find((entry) => entry.params.appName === 'sized')

    expect(item?.params.sizeBytes).toBe(123456)
    expect(item?.params.size).toBeUndefined()
  })

  it('falls back to the total download size when the manifest has no tag sizes', async () => {
    const { libraryManagerMap } = await import('backend/storeManagers')
    jest.mocked(libraryManagerMap.steam.getInstallInfo).mockResolvedValueOnce({
      manifest: { download_size: 8423765675, tag_download_size: [] }
    } as never)
    const entry = element('no-tag-sizes')
    entry.params.sdlList = []

    await dm.addToQueue(entry)
    await flush()

    expect(sizeBytesFor('no-tag-sizes')).toBe(8423765675)
  })

  it('falls back to the total download size when no SDL tags are selected', async () => {
    const { libraryManagerMap } = await import('backend/storeManagers')
    jest.mocked(libraryManagerMap.steam.getInstallInfo).mockResolvedValueOnce({
      manifest: {
        download_size: 1000,
        tag_download_size: [{ tag: 'FortniteBR', size: 400 }]
      }
    } as never)
    const entry = element('no-sdl-selected')
    entry.params.sdlList = []

    await dm.addToQueue(entry)
    await flush()

    expect(sizeBytesFor('no-sdl-selected')).toBe(1000)
  })

  it('uses the summed tag sizes when SDL tags are selected', async () => {
    const { libraryManagerMap } = await import('backend/storeManagers')
    jest.mocked(libraryManagerMap.steam.getInstallInfo).mockResolvedValueOnce({
      manifest: {
        download_size: 1000,
        tag_download_size: [
          { tag: 'FortniteBR', size: 400 },
          { tag: 'FortniteCreative', size: 600 }
        ]
      }
    } as never)
    const entry = element('sdl-selected')
    entry.params.sdlList = ['FortniteBR']

    await dm.addToQueue(entry)
    await flush()

    expect(sizeBytesFor('sdl-selected')).toBe(400)
  })

  it('leaves the numeric size undefined when install info is missing', async () => {
    await dm.addToQueue(element('unsized'))
    await flush()

    const item = dm
      .getQueueInformation()
      .elements.find((entry) => entry.params.appName === 'unsized')

    expect(item?.params.sizeBytes).toBeUndefined()
  })
})
