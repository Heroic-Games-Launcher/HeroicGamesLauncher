import ItchioGame from '../games'

const mockCall = jest.fn<Promise<unknown>, [string, Record<string, unknown>]>()

jest.mock('electron', () => ({ dialog: {} }))
jest.mock('../butlerd', () => ({
  getClient: () => Promise.resolve({ call: mockCall, on: () => jest.fn() })
}))
jest.mock('../electronStores', () => ({
  installStore: { set: jest.fn(), delete: jest.fn() }
}))
jest.mock('../library', () => ({
  butlerdPlatformKey: () => 'linux',
  gameIdFromAppName: () => 10,
  getGameInfo: () => ({
    app_name: 'itchio-10',
    title: 'Game',
    is_installed: true,
    caveId: 'cave',
    install: { platform: 'linux' }
  }),
  installState: jest.fn(),
  uploadInstalledPlatform: () => 'linux'
}))
jest.mock('../launchCandidate', () => ({
  pickLaunchCandidate: () => ({ path: 'game' }),
  isDebugSymbolFile: () => false
}))
jest.mock('../executable', () => ({ ensureExecutablePermission: jest.fn() }))
jest.mock('../screenshots', () => ({ getItchioScreenshots: jest.fn() }))
jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('backend/main_window', () => ({ getMainWindow: jest.fn() }))
jest.mock('backend/utils', () => ({ sendProgressUpdate: jest.fn() }))
jest.mock('backend/storeManagers/storeManagerCommon/games', () => ({}))
jest.mock('backend/shortcuts/shortcuts/shortcuts', () => ({}))
jest.mock('backend/shortcuts/nonesteamgame/nonesteamgame', () => ({}))
jest.mock('backend/logger', () => ({
  createGameLogWriter: () =>
    Promise.resolve({ logInfo: jest.fn(), close: jest.fn() }),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  logError: jest.fn(),
  LogPrefix: { Itchio: 'Itchio' }
}))

const upload = { id: 5, filename: 'game.zip', size: 1, platforms: {} }

function mockUpdates(result: unknown) {
  mockCall.mockImplementation((method) =>
    Promise.resolve(
      {
        'Fetch.Cave': { cave: { id: 'cave', upload } },
        CheckUpdate: result,
        'Install.Queue': {
          id: 'job',
          installFolder: '/games/game',
          stagingFolder: '/staging',
          caveId: 'cave'
        },
        'Install.Perform': {}
      }[method]
    )
  )
}

function queued() {
  return mockCall.mock.calls
    .filter(([method]) => method === 'Install.Queue')
    .map(([, params]) => params)
}

beforeEach(() => mockCall.mockReset())

describe('itch.io update', () => {
  it('asks butlerd for the new build of the installed upload', async () => {
    const other = { ...upload, id: 6 }
    mockUpdates({
      updates: [
        {
          caveId: 'cave',
          choices: [
            { upload: other, build: { id: 90 }, confidence: 1 },
            { upload, build: { id: 2 }, confidence: 1 }
          ]
        }
      ]
    })

    expect(await new ItchioGame('itchio-10').update()).toEqual({
      status: 'done'
    })
    expect(queued()).toEqual([
      { caveId: 'cave', reason: 'update', upload, build: { id: 2 } }
    ])
  })

  it('does not reinstall when there is no update', async () => {
    mockUpdates({ updates: [] })

    expect((await new ItchioGame('itchio-10').update()).status).toBe('done')
    expect(queued()).toEqual([])
  })

  it('reports an update check that failed', async () => {
    mockUpdates({ updates: [], warnings: ['no network'] })

    expect(await new ItchioGame('itchio-10').update()).toEqual({
      status: 'error',
      error: 'no network'
    })
  })

  it('does not switch to a different upload', async () => {
    mockUpdates({
      updates: [
        {
          caveId: 'cave',
          choices: [{ upload: { ...upload, id: 6 }, confidence: 0.5 }]
        }
      ]
    })

    expect((await new ItchioGame('itchio-10').update()).status).toBe('error')
    expect(queued()).toEqual([])
  })

  it('keeps the installed build for a repair', async () => {
    mockUpdates({ updates: [] })

    await new ItchioGame('itchio-10').repair()
    expect(queued()).toEqual([{ caveId: 'cave', reason: 'reinstall' }])
  })
})
