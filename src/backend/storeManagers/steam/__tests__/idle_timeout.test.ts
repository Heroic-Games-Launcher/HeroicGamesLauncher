import { callRunner } from 'backend/launcher'
import type { ExecResult } from 'common/types'

jest.mock('backend/launcher', () => ({ callRunner: jest.fn() }))
jest.mock('child_process', () => ({
  spawn: jest.fn(() => ({ on: jest.fn(), unref: jest.fn(), pid: 1 }))
}))
jest.mock('backend/utils', () => ({
  getAureliaBin: jest.fn(() => ({ dir: '', bin: 'aurelia' })),
  formatTime: jest.fn(),
  sendProgressUpdate: jest.fn()
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('backend/constants/paths', () => ({ appFolder: '/tmp/heroic' }))

const mockStore = new Map<string, unknown>()
jest.mock('../electronStores', () => ({
  configStore: {
    get: (key: string, fallback: unknown) => mockStore.get(key) ?? fallback,
    set: (key: string, value: unknown) => {
      mockStore.set(key, value)
    }
  }
}))

const run = callRunner as jest.MockedFunction<typeof callRunner>

function idle(minutes: number): ExecResult {
  return { stdout: `{"daemon_idle_timeout_mins":${minutes}}`, stderr: '' }
}

/** Args and env of call `n`. */
function call(n: number) {
  const [args, , options] = run.mock.calls[n]
  return { args, env: options?.env }
}

// Fresh module state per test
function load(): typeof import('../aurelia') {
  let mod: typeof import('../aurelia') | undefined
  jest.isolateModules(() => {
    mod = jest.requireActual<typeof import('../aurelia')>('../aurelia')
  })
  return mod!
}

beforeEach(() => {
  mockStore.clear()
  // Owner link off for these
  mockStore.set('aureliaExitWithHeroic', false)
  run.mockReset()
})

describe('Aurelia idle timeout', () => {
  it('reads and writes without the daemon', async () => {
    const aurelia = load()
    run.mockResolvedValueOnce(idle(30))
    await expect(aurelia.getAureliaIdleTimeout()).resolves.toBe(30)

    run.mockResolvedValueOnce(idle(0))
    await expect(aurelia.setAureliaIdleTimeout(0)).resolves.toBe(0)

    expect(call(0).args).toEqual(['config', 'daemon-idle-timeout', '--json'])
    expect(call(1).args).toEqual([
      'config',
      'daemon-idle-timeout',
      'off',
      '--json'
    ])
    expect(call(0).env).toMatchObject({ AURELIA_NO_DAEMON: '1' })
    expect(mockStore.get('aureliaIdleTimeoutSeeded')).toBe(true)
  })

  it('is undefined when Aurelia lacks the option', async () => {
    const aurelia = load()
    run.mockResolvedValueOnce({ stdout: '', stderr: 'unrecognized' })
    await expect(aurelia.getAureliaIdleTimeout()).resolves.toBeUndefined()
  })

  it('writes the default once, before the first daemon', async () => {
    const aurelia = load()
    run
      .mockResolvedValueOnce(idle(0))
      .mockResolvedValueOnce(idle(15))
      .mockResolvedValue({ stdout: '{}', stderr: '' })

    await aurelia.runAureliaCommand(['list'])

    expect(call(1).args).toEqual([
      'config',
      'daemon-idle-timeout',
      '15',
      '--json'
    ])
    expect(mockStore.get('aureliaIdleTimeoutSeeded')).toBe(true)
  })

  it("keeps the user's choice", async () => {
    const aurelia = load()
    run
      .mockResolvedValueOnce(idle(45))
      .mockResolvedValue({ stdout: '{}', stderr: '' })

    await aurelia.runAureliaCommand(['list'])

    // Only the read, then the command
    expect(call(0).args).toEqual(['config', 'daemon-idle-timeout', '--json'])
    expect(call(1).args).toEqual(['list'])
    expect(run).toHaveBeenCalledTimes(2)
    expect(mockStore.get('aureliaIdleTimeoutSeeded')).toBe(true)
  })
})
