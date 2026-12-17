import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

jest.mock('node:fs', (): typeof import('node:fs') => ({
  ...jest.requireActual<typeof import('node:fs')>('node:fs'),
  readdirSync: jest.fn()
}))

import {
  findNativeGamePids,
  readNativeProcesses,
  stoppedGameStatus,
  stopNeedsWineShutdown,
  stopNativeGame,
  type NativeProcess
} from '../stop'

function nativeProcess(
  pid: number,
  ppid: number,
  cmdline: string[],
  options: { cwd?: string; executable?: string } = {}
): NativeProcess {
  return { pid, ppid, cmdline, ...options }
}

describe('zoom stop', () => {
  it('only shuts Wine down for non-native launches', () => {
    expect(stopNeedsWineShutdown(false)).toBe(true)
    expect(stopNeedsWineShutdown(true)).toBe(false)
  })

  it('clears the playing state for the right game', () => {
    expect(stoppedGameStatus('zoom-1')).toEqual({
      appName: 'zoom-1',
      runner: 'zoom',
      status: 'done'
    })
  })
})

// POSIX permissions and symlinks decide the match, so these cases do not
// apply on Windows.
const describePosix = process.platform === 'win32' ? describe.skip : describe
const readdirSyncMock = jest.mocked(readdirSync)

describePosix('findNativeGamePids', () => {
  let root: string
  let install: string
  let linkedInstall: string
  let script: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'zoom-stop-'))
    install = join(root, 'Games', 'Foo')
    mkdirSync(install, { recursive: true })
    script = join(install, 'start.sh')
    writeFileSync(script, '#!/bin/sh\n', { mode: 0o755 })
    symlinkSync(join(root, 'Games'), join(root, 'GamesLink'))
    linkedInstall = join(root, 'GamesLink', 'Foo')
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('finds the launcher script and its children', () => {
    const processes = [
      nativeProcess(100, 1, ['/bin/bash', script], {
        cwd: install,
        executable: '/usr/bin/bash'
      }),
      nativeProcess(101, 100, [join(install, 'bin', 'game')], {
        cwd: join(install, 'bin'),
        executable: join(install, 'bin', 'game')
      }),
      nativeProcess(200, 1, ['/usr/bin/unrelated'], {
        cwd: root,
        executable: '/usr/bin/unrelated'
      })
    ]

    expect(findNativeGamePids(processes, 'start.sh', install)).toEqual([
      100, 101
    ])
  })

  it('finds a child that was reparented after the script was aborted', () => {
    const processes = [
      nativeProcess(101, 1, [join(install, 'bin', 'game')], {
        cwd: join(install, 'bin'),
        executable: join(install, 'bin', 'game')
      })
    ]

    expect(findNativeGamePids(processes, 'start.sh', install)).toEqual([101])
  })

  it('finds an interpreter with cwd inside the install and no game argv', () => {
    const processes = [
      nativeProcess(301, 1, ['/usr/bin/python3'], {
        cwd: install,
        executable: '/usr/bin/python3'
      })
    ]

    expect(findNativeGamePids(processes, 'start.sh', install)).toEqual([301])
  })

  it('finds a script that is not executable when an interpreter runs it', () => {
    chmodSync(script, 0o644)
    const processes = [
      nativeProcess(300, 1, ['/usr/bin/python3', script], {
        cwd: root,
        executable: '/usr/bin/python3'
      })
    ]

    expect(findNativeGamePids(processes, 'start.sh', install)).toEqual([300])
  })

  it('matches the script through a symlinked install path', () => {
    const processes = [
      nativeProcess(400, 1, ['/bin/bash', join(linkedInstall, 'start.sh')], {
        cwd: linkedInstall,
        executable: '/usr/bin/bash'
      })
    ]

    expect(findNativeGamePids(processes, 'start.sh', linkedInstall)).toEqual([
      400
    ])
  })

  it('ignores a media file passed to another program', () => {
    const soundtrack = join(install, 'soundtrack.ogg')
    writeFileSync(soundtrack, 'audio')

    const processes = [
      nativeProcess(500, 1, ['/usr/bin/mpv', soundtrack], {
        cwd: root,
        executable: '/usr/bin/mpv'
      })
    ]

    expect(findNativeGamePids(processes, 'start.sh', install)).toEqual([])
  })

  it('does not match a sibling folder with the same prefix', () => {
    const sibling = join(root, 'Games', 'Foobar')
    mkdirSync(sibling, { recursive: true })
    const siblingScript = join(sibling, 'start.sh')
    writeFileSync(siblingScript, '#!/bin/sh\n', { mode: 0o755 })

    const processes = [
      nativeProcess(700, 1, ['/bin/bash', siblingScript], {
        cwd: sibling,
        executable: '/usr/bin/bash'
      })
    ]

    expect(findNativeGamePids(processes, 'start.sh', install)).toEqual([])
  })

  it('returns no processes when proc cannot be read', () => {
    readdirSyncMock.mockImplementationOnce(() => {
      throw new Error('denied')
    })

    expect(readNativeProcesses('/proc')).toEqual([])
  })

  it('ignores processes outside the install path', () => {
    const outside = join(root, 'Bar', 'game.love')
    mkdirSync(join(root, 'Bar'), { recursive: true })
    writeFileSync(outside, '')

    const processes = [
      nativeProcess(600, 1, ['/usr/bin/love', outside], {
        cwd: root,
        executable: '/usr/bin/love'
      })
    ]

    expect(findNativeGamePids(processes, 'start.sh', install)).toEqual([])
  })

  it('terminates the matched processes', () => {
    const kill = jest.fn()
    const killed = stopNativeGame('start.sh', install, {
      readProcesses: () => [
        nativeProcess(100, 1, ['/bin/bash', script], {
          cwd: install,
          executable: '/usr/bin/bash'
        }),
        nativeProcess(101, 100, [join(install, 'bin', 'game')], {
          cwd: join(install, 'bin'),
          executable: join(install, 'bin', 'game')
        })
      ],
      kill
    })

    expect(kill).toHaveBeenCalledTimes(2)
    expect(kill).toHaveBeenCalledWith(100, 'SIGTERM')
    expect(kill).toHaveBeenCalledWith(101, 'SIGTERM')
    expect([...killed].sort((a, b) => a - b)).toEqual([100, 101])
  })

  it('ignores processes that already exited', () => {
    const kill = jest.fn((pid: number) => {
      if (pid === 101) {
        throw new Error('kill ESRCH')
      }
    })

    const killed = stopNativeGame('start.sh', install, {
      readProcesses: () => [
        nativeProcess(100, 1, ['/bin/bash', script], {
          cwd: install,
          executable: '/usr/bin/bash'
        }),
        nativeProcess(101, 100, [join(install, 'bin', 'game')], {
          cwd: join(install, 'bin'),
          executable: join(install, 'bin', 'game')
        })
      ],
      kill
    })

    expect(killed).toEqual([100])
  })

  it('survives an unreadable process table', () => {
    readdirSyncMock.mockImplementation(() => {
      throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
    })
    const kill = jest.fn()

    const killed = stopNativeGame('start.sh', install, { kill })

    expect(killed).toEqual([])
    expect(kill).not.toHaveBeenCalled()
  })

  it('never terminates Heroic itself', () => {
    const kill = jest.fn()
    const killed = stopNativeGame('start.sh', install, {
      readProcesses: () => [
        nativeProcess(process.pid, 1, ['/bin/bash', script], {
          cwd: install,
          executable: '/usr/bin/node'
        })
      ],
      kill
    })

    expect(kill).not.toHaveBeenCalled()
    expect(killed).toEqual([])
  })
})
