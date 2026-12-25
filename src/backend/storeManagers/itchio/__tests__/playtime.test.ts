import ItchioLibraryManager from '../library'

const mockCall = jest.fn<Promise<unknown>, [string, Record<string, unknown>]>()
const mockGetClient = jest.fn<Promise<unknown>, []>()
const mockGetNodefault = jest.fn<number | undefined, [string]>()

jest.mock('../butlerd', () => ({
  getClient: () => mockGetClient()
}))
jest.mock('../electronStores', () => ({
  configStore: {
    get_nodefault: (key: string) => mockGetNodefault(key)
  },
  installStore: { get: jest.fn(), set: jest.fn() },
  libraryStore: { get: () => [], set: jest.fn() }
}))
jest.mock('../user', () => ({
  ItchioUser: { isLoggedIn: () => true }
}))
jest.mock('../setup', () => ({ __esModule: true, default: jest.fn() }))
jest.mock('../games', () => ({ __esModule: true, default: class {} }))
jest.mock('../constants', () => ({
  butlerDbPath: '/tmp/itchio/butler.db',
  itchioStoreConfigPath: '/tmp/itchio/config.json'
}))
jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('backend/logger', () => ({
  logInfo: jest.fn(),
  logDebug: jest.fn(),
  logWarning: jest.fn(),
  logError: jest.fn(),
  LogPrefix: { Itchio: 'Itchio' }
}))
jest.mock('backend/constants/environment', () => ({ isLinux: true }))
jest.mock('backend/importExport/constants', () => ({ BACKUP_PATHS: {} }))

function playtime(appName: string): Promise<number | undefined> {
  return new ItchioLibraryManager().getItchioPlaytime(appName)
}

function mockSecondsRun(secondsRun: number): void {
  mockCall.mockResolvedValue({
    interaction: { userId: 1, gameId: 10, secondsRun }
  })
}

beforeEach(() => {
  mockCall.mockReset()
  mockGetClient.mockReset()
  mockGetNodefault.mockReset()
  mockGetNodefault.mockReturnValue(42)
  mockGetClient.mockResolvedValue({ call: mockCall })
})

describe('itch.io playtime', () => {
  it('returns the server total in whole minutes', async () => {
    mockSecondsRun(7200)

    const result = await playtime('itchio-7200')

    expect(result).toBe(120)
    expect(mockCall).toHaveBeenCalledWith('Fetch.GameInteraction', {
      profileId: 42,
      gameId: 7200,
      fresh: true
    })
  })

  it('ignores app names that do not contain a game id', async () => {
    const result = await playtime('itchio-my-game')

    expect(result).toBeUndefined()
    expect(mockCall).not.toHaveBeenCalled()
  })

  it('returns nothing without a profile id', async () => {
    mockGetNodefault.mockReturnValue(undefined)
    mockSecondsRun(7200)

    const result = await playtime('itchio-7201')

    expect(result).toBeUndefined()
    expect(mockCall).not.toHaveBeenCalled()
  })

  it('returns nothing when the server has no interaction', async () => {
    mockCall.mockResolvedValue({ stale: false })

    const result = await playtime('itchio-7202')

    expect(result).toBeUndefined()
  })

  it('returns nothing when the cached interaction is stale', async () => {
    mockCall.mockResolvedValue({
      interaction: { userId: 1, gameId: 10, secondsRun: 5400 },
      stale: true
    })

    const result = await playtime('itchio-7203')

    expect(result).toBeUndefined()
  })

  it('returns nothing when no time was recorded', async () => {
    mockSecondsRun(0)

    const result = await playtime('itchio-7204')

    expect(result).toBeUndefined()
  })

  it('swallows butlerd failures', async () => {
    mockGetClient.mockRejectedValue(new Error('butlerd is not running'))

    await expect(playtime('itchio-7205')).resolves.toBeUndefined()
  })

  it('caches the result for a repeated lookup', async () => {
    mockSecondsRun(7200)

    const first = await playtime('itchio-7206')
    const second = await playtime('itchio-7206')

    expect(first).toBe(120)
    expect(second).toBe(120)
    expect(mockCall).toHaveBeenCalledTimes(1)
  })
})
