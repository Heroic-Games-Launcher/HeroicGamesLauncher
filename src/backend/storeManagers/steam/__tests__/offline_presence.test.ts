import type LogWriter from 'backend/logger/log_writer'

const store = new Map<string, unknown>()
const mockGetPresence = jest.fn()
const mockSetPresence = jest.fn()
const mockRunAurelia = jest.fn()

jest.mock('backend/logger', () => ({
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('../utils', () => ({
  describeError: (error: unknown) => String(error)
}))
jest.mock('../aurelia', () => ({
  getAureliaPresence: () => mockGetPresence() as Promise<string>,
  setAureliaPresence: (mode: string) => mockSetPresence(mode) as Promise<void>,
  runAurelia: (args: string[]) => mockRunAurelia(args) as Promise<unknown>
}))
jest.mock('../electronStores', () => ({
  configStore: {
    get: (key: string, fallback: unknown) => store.get(key) ?? fallback,
    set: (key: string, value: unknown) => store.set(key, value),
    delete: (key: string) => store.delete(key)
  }
}))

const logWriter = {
  logInfo: jest.fn(),
  logWarning: jest.fn()
} as unknown as LogWriter

async function load() {
  let mod!: typeof import('../offline_presence')
  await jest.isolateModulesAsync(async () => {
    mod = await import('../offline_presence')
  })
  return mod
}

beforeEach(() => {
  store.clear()
  jest.clearAllMocks()
  mockGetPresence.mockResolvedValue('online')
})

describe('offline presence', () => {
  it('hides presence and restores it after exit', async () => {
    const { enterOfflinePresence, leaveOfflinePresence } = await load()
    await enterOfflinePresence(logWriter)
    expect(mockSetPresence).toHaveBeenLastCalledWith('offline')
    expect(mockRunAurelia).toHaveBeenCalledWith(['account'])
    expect(store.get('presenceRestore')).toBe(true)

    await leaveOfflinePresence()
    expect(mockSetPresence).toHaveBeenLastCalledWith('online')
    expect(store.has('presenceRestore')).toBe(false)
  })

  it('waits for the last offline game', async () => {
    const { enterOfflinePresence, leaveOfflinePresence } = await load()
    await enterOfflinePresence(logWriter)
    await enterOfflinePresence(logWriter)
    await leaveOfflinePresence()
    expect(mockSetPresence).toHaveBeenCalledTimes(1)
    await leaveOfflinePresence()
    expect(mockSetPresence).toHaveBeenLastCalledWith('online')
  })

  it('keeps a presence the user set offline', async () => {
    mockGetPresence.mockResolvedValue('offline')
    const { enterOfflinePresence, leaveOfflinePresence } = await load()
    await enterOfflinePresence(logWriter)
    await leaveOfflinePresence()
    expect(mockSetPresence).not.toHaveBeenCalled()
  })

  it('recovers after a crash', async () => {
    store.set('presenceRestore', true)
    const { recoverOfflinePresence } = await load()
    await recoverOfflinePresence()
    expect(mockSetPresence).toHaveBeenCalledWith('online')
    expect(store.has('presenceRestore')).toBe(false)
  })
})
