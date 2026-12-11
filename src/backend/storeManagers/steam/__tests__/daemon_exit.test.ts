import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { spawn } from 'child_process'
import { callRunner } from 'backend/launcher'
import { windowsDaemonInfoPath } from '../daemon_paths'

const mockAppFolder = mkdtempSync(join(tmpdir(), 'heroic-aurelia-'))
const mockEnv = { noGui: false }
const mockStore = new Map<string, unknown>()

jest.mock('backend/launcher', () => ({ callRunner: jest.fn() }))
jest.mock('child_process', () => ({ spawn: jest.fn() }))
jest.mock('backend/constants/environment', () => ({
  get isCLINoGui() {
    return mockEnv.noGui
  }
}))
jest.mock('backend/utils', () => ({
  getAureliaBin: () => ({ dir: '', bin: 'aurelia' }),
  formatTime: jest.fn(),
  sendProgressUpdate: jest.fn()
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('backend/constants/paths', () => ({ appFolder: mockAppFolder }))
jest.mock('../electronStores', () => ({
  configStore: {
    get: (key: string, fallback: unknown) => mockStore.get(key) ?? fallback,
    set: (key: string, value: unknown) => {
      mockStore.set(key, value)
    }
  }
}))

const spawned = spawn as jest.MockedFunction<typeof spawn>
const run = callRunner as jest.MockedFunction<typeof callRunner>
const configDir = join(mockAppFolder, 'aurelia')

// Fresh module state per test
function load(): typeof import('../aurelia') {
  let mod: typeof import('../aurelia') | undefined
  jest.isolateModules(() => {
    mod = jest.requireActual<typeof import('../aurelia')>('../aurelia')
  })
  return mod!
}

/** Marker naming a live pid. */
function writeMarker(ownerPid?: number) {
  writeFileSync(
    join(configDir, 'daemon.info'),
    JSON.stringify({ version: '0.5.7', pid: process.pid, owner_pid: ownerPid })
  )
}

/** Aurelia reports these features. */
function features(...list: string[]) {
  run.mockImplementation(async (args) =>
    Promise.resolve({
      stdout:
        args[0] === 'capabilities' ? JSON.stringify({ features: list }) : '{}',
      stderr: ''
    })
  )
}

function login() {
  writeFileSync(join(configDir, 'session.json'), '{}')
}

/** Spawn calls with these args. */
function spawnsOf(...args: string[]) {
  return spawned.mock.calls.filter(
    ([, argv]) => JSON.stringify(argv) === JSON.stringify(args)
  )
}

beforeEach(() => {
  rmSync(configDir, { recursive: true, force: true })
  mkdirSync(configDir, { recursive: true })
  mockEnv.noGui = false
  mockStore.clear()
  // Idle default already written
  mockStore.set('aureliaIdleTimeoutSeeded', true)
  // Config resets mocks per test
  spawned.mockImplementation(
    () =>
      ({
        pid: process.pid,
        unref: jest.fn(),
        on: (event: string, cb: () => void) => {
          if (event === 'close') setImmediate(cb)
        }
      }) as unknown as ReturnType<typeof spawn>
  )
  run.mockResolvedValue({ stdout: '{}', stderr: '' })
})

afterAll(() => {
  rmSync(mockAppFolder, { recursive: true, force: true })
})

describe('stopAureliaDaemonOnExit', () => {
  it('drains the daemon without a session', async () => {
    writeMarker()
    await load().stopAureliaDaemonOnExit()

    const drains = spawnsOf('daemon', 'drain')
    expect(drains).toHaveLength(1)
    expect(drains[0][2]?.env).toMatchObject({ AURELIA_NO_SPAWN: '1' })
  })

  it('keeps the daemon with a session', async () => {
    mockStore.set('aureliaExitWithHeroic', false)
    features('daemon.owner_pid')
    writeMarker()
    login()
    await load().stopAureliaDaemonOnExit()

    expect(spawnsOf('daemon', 'drain')).toHaveLength(0)
  })

  it('keeps it on older Aurelia', async () => {
    features()
    writeMarker()
    login()
    await load().stopAureliaDaemonOnExit()

    expect(spawnsOf('daemon', 'drain')).toHaveLength(0)
  })

  it('drains our own daemon on --no-gui', async () => {
    login()
    mockEnv.noGui = true
    const aurelia = load()
    // Spawns the daemon this run
    await aurelia.runAureliaCommand(['list'])
    writeMarker()
    await aurelia.stopAureliaDaemonOnExit()

    expect(spawnsOf('daemon', 'drain')).toHaveLength(1)
  })

  it("keeps someone else's daemon on --no-gui", async () => {
    writeMarker()
    login()
    mockEnv.noGui = true
    await load().stopAureliaDaemonOnExit()

    expect(spawnsOf('daemon', 'drain')).toHaveLength(0)
  })

  it('does nothing without a daemon', async () => {
    await load().stopAureliaDaemonOnExit()
    expect(spawnsOf('daemon', 'drain')).toHaveLength(0)
  })
})

describe('exit with Heroic', () => {
  it('links the daemon when supported', async () => {
    mockStore.set('aureliaExitWithHeroic', true)
    features('daemon.owner_pid')
    await load().runAureliaCommand(['list'])

    expect(spawnsOf('daemon', '--owner-pid', String(process.pid))).toHaveLength(
      1
    )
  })

  it('plain daemon on older Aurelia', async () => {
    mockStore.set('aureliaExitWithHeroic', true)
    features()
    await load().runAureliaCommand(['list'])

    expect(spawnsOf('daemon')).toHaveLength(1)
  })

  it('links by default', async () => {
    features('daemon.owner_pid')
    await load().runAureliaCommand(['list'])

    expect(spawnsOf('daemon', '--owner-pid', String(process.pid))).toHaveLength(
      1
    )
  })

  it('plain daemon when off', async () => {
    mockStore.set('aureliaExitWithHeroic', false)
    features('daemon.owner_pid')
    await load().runAureliaCommand(['list'])

    expect(spawnsOf('daemon')).toHaveLength(1)
  })

  it('leaves a linked daemon alone', async () => {
    writeMarker(process.pid)
    await load().stopAureliaDaemonOnExit()

    expect(spawnsOf('daemon', 'drain')).toHaveLength(0)
  })

  it('drains an unlinked daemon despite session', async () => {
    features('daemon.owner_pid')
    writeMarker()
    login()
    await load().stopAureliaDaemonOnExit()

    expect(spawnsOf('daemon', 'drain')).toHaveLength(1)
  })

  it('reports unsupported as undefined', async () => {
    features()
    await expect(load().getAureliaExitWithHeroic()).resolves.toBeUndefined()
  })
})

describe('session-less settings', () => {
  it('reads Steam config without the daemon', async () => {
    run.mockResolvedValue({
      stdout: '{"platform_switch_install":"play"}',
      stderr: ''
    })
    await load().getSteamPlatformSwitchInstall()

    expect(spawnsOf('daemon')).toHaveLength(0)
    expect(run.mock.calls[0][2]?.env).toMatchObject({ AURELIA_NO_DAEMON: '1' })
  })

  it('uses the daemon once logged in', async () => {
    login()
    run.mockResolvedValue({
      stdout: '{"platform_switch_install":"play"}',
      stderr: ''
    })
    await load().getSteamPlatformSwitchInstall()

    expect(spawnsOf('daemon')).toHaveLength(1)
  })
})

describe('windowsDaemonInfoPath', () => {
  // Name Aurelia wrote under Wine
  it("matches Aurelia's marker name", () => {
    const path = windowsDaemonInfoPath('\\\\.\\pipe\\aurelia-heroic-alex', {
      TEMP: '/temp'
    })
    expect(path).toBe(join('/temp', '--.-pipe-aurelia-heroic-alex.info'))
  })

  it('prefers TMP like Rust', () => {
    const path = windowsDaemonInfoPath('p', { TMP: '/a', TEMP: '/b' })
    expect(path).toBe(join('/a', 'p.info'))
  })

  it('maps each non-ASCII char once', () => {
    const path = windowsDaemonInfoPath('ü😀', { TEMP: '/t' })
    expect(path).toBe(join('/t', '--.info'))
  })
})
