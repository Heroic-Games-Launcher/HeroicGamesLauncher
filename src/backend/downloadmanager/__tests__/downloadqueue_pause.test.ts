import Store from 'electron-store'
import type { DMQueueElement, DMStatus } from 'common/types'

jest.mock('backend/storeManagers', () => {
  const game = {
    getGameInfo: () => ({ title: 'Game', folder_name: 'game' }),
    install: jest.fn(),
    update: jest.fn(),
    stop: jest.fn()
  }
  const manager = {
    getGameInfo: () => ({}),
    getInstallInfo: jest.fn(async () => Promise.resolve(undefined)),
    getGame: () => game
  }
  return { libraryManagerMap: { steam: manager } }
})
jest.mock('../../utils', () => ({
  isEpicServiceOffline: jest.fn(async () => false),
  sendGameStatusUpdate: jest.fn()
}))
jest.mock('../../ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('../../dialog/dialog', () => ({
  notify: jest.fn(),
  showDialogBoxModalAuto: jest.fn()
}))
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
jest.mock('backend/online_monitor', () => ({
  onConnectivityChange: jest.fn(),
  isOnline: () => true
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { DownloadManager: 'DownloadManager', Backend: 'Backend' }
}))

let resolveInstall: ((result: { status: DMStatus }) => void) | null = null

function element(appName: string): DMQueueElement {
  return {
    type: 'install',
    params: {
      appName,
      runner: 'steam',
      path: '/games',
      platformToInstall: 'linux',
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
let install: jest.Mock
let sendGameStatusUpdate: jest.Mock

beforeEach(async () => {
  new Store({ cwd: 'store', name: 'download-manager' }).clear()
  resolveInstall = null
  jest.resetModules()

  const managers = await import('backend/storeManagers')
  install = managers.libraryManagerMap.steam.getGame('game')
    .install as unknown as jest.Mock
  install.mockImplementation(
    () => new Promise((resolve) => (resolveInstall = resolve))
  )
  sendGameStatusUpdate = (await import('../../utils'))
    .sendGameStatusUpdate as unknown as jest.Mock

  dm = await import('../downloadqueue')
})

describe('pausing an install', () => {
  it('keeps the item status on pause and reports done only after it finishes', async () => {
    await dm.addToQueue(element('pausable'))
    await flush()

    dm.pauseCurrentDownload()
    resolveInstall!({ status: 'abort' })
    await flush()

    expect(sendGameStatusUpdate).not.toHaveBeenCalledWith(
      expect.objectContaining({ appName: 'pausable', status: 'done' })
    )
    expect(sendGameStatusUpdate).toHaveBeenCalledWith({
      appName: 'pausable',
      runner: 'steam',
      folder: '/games',
      status: 'installing',
      context: 'paused'
    })

    await dm.resumeCurrentDownload()
    await flush()

    expect(sendGameStatusUpdate).toHaveBeenCalledWith({
      appName: 'pausable',
      runner: 'steam',
      folder: '/games',
      status: 'installing'
    })

    resolveInstall!({ status: 'done' })
    await flush()

    expect(sendGameStatusUpdate).toHaveBeenCalledWith({
      appName: 'pausable',
      runner: 'steam',
      status: 'done'
    })
  })
})
