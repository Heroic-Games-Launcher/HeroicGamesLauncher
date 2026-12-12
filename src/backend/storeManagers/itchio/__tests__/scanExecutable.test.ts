import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync
} from 'graceful-fs'
import { tmpdir } from 'os'
import { join } from 'path'

import { ensureExecutablePermission } from '../executable'
import { scanForExecutable } from '../scanExecutable'

jest.mock('backend/logger', () => ({
  logWarning: jest.fn(),
  LogPrefix: { Itchio: 'Itchio' }
}))

const ELF = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00])
const SCRIPT = '#!/bin/sh\necho hello\n'

let folder: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'itch-scan-'))
})

afterEach(() => {
  rmSync(folder, { recursive: true, force: true })
})

function writeFile(
  relativePath: string,
  content: string | Buffer,
  mode = 0o644
): string {
  const path = join(folder, relativePath)
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, content)
  chmodSync(path, mode)
  return path
}

describe('scanForExecutable on Linux', () => {
  it('finds the game ELF instead of a larger library or asset tree', () => {
    writeFile('game', ELF, 0o755)
    writeFile('lib/libfoo.so', Buffer.concat([ELF, Buffer.alloc(5000)]), 0o755)
    writeFile('assets/game.pck', Buffer.alloc(8000), 0o755)

    expect(scanForExecutable(folder, 'linux')).toBe(join(folder, 'game'))
  })

  it('finds a shebang script when there is no ELF binary', () => {
    writeFile('game-data.dat', Buffer.alloc(5000))
    writeFile('start.sh', SCRIPT)

    expect(scanForExecutable(folder, 'linux')).toBe(join(folder, 'start.sh'))
  })

  it('skips Unity debug players shipped next to the game binary', () => {
    writeFile('ALightLongGoneInstrumental.x86_64', ELF, 0o755)
    writeFile(
      'UnityPlayer_s.debug',
      Buffer.concat([ELF, Buffer.alloc(41306552)]),
      0o755
    )
    writeFile(
      'LinuxPlayer_s.debug',
      Buffer.concat([ELF, Buffer.alloc(16064)]),
      0o755
    )
    writeFile(
      'UnityPlayer.so',
      Buffer.concat([ELF, Buffer.alloc(33486160)]),
      0o755
    )

    expect(scanForExecutable(folder, 'linux')).toBe(
      join(folder, 'ALightLongGoneInstrumental.x86_64')
    )
  })

  it('prefers a top-level start.sh over a larger binary in bin/', () => {
    writeFile('start.sh', SCRIPT)
    writeFile('bin/game', Buffer.concat([ELF, Buffer.alloc(5000)]))

    expect(scanForExecutable(folder, 'linux')).toBe(join(folder, 'start.sh'))
  })

  it('prefers .sh on a size tie at the same depth', () => {
    writeFile(
      'run',
      Buffer.concat([ELF, Buffer.alloc(SCRIPT.length - ELF.length)])
    )
    writeFile('start.sh', SCRIPT)

    expect(scanForExecutable(folder, 'linux')).toBe(join(folder, 'start.sh'))
  })

  it('accepts a shebang script without extension and applies chmod', () => {
    const script = writeFile('launcher', SCRIPT, 0o644)

    const picked = scanForExecutable(folder, 'linux')
    expect(picked).toBe(script)

    ensureExecutablePermission(picked, 'linux')
    expect(statSync(script).mode & 0o777).toBe(0o755)
  })

  it('accepts a shebang with a space after #!', () => {
    const script = writeFile('launcher', '#! /bin/sh\necho hello\n')

    expect(scanForExecutable(folder, 'linux')).toBe(script)
  })

  it('ignores a shebang without an absolute interpreter', () => {
    writeFile('fake-script', '#!RP6502\nnot a script', 0o755)

    expect(scanForExecutable(folder, 'linux')).toBeUndefined()
  })

  it('skips a top-level install.sh in favor of the real binary', () => {
    writeFile('install.sh', SCRIPT)
    writeFile('bin/game', ELF)

    expect(scanForExecutable(folder, 'linux')).toBe(join(folder, 'bin/game'))
  })

  it('skips symlinks, including ones pointing at library files', () => {
    writeFile('outside.so', ELF)
    symlinkSync('outside.so', join(folder, 'game-link'))
    writeFile('game', ELF)

    expect(scanForExecutable(folder, 'linux')).toBe(join(folder, 'game'))
  })

  it('skips executable-bit files that are not ELF or shebang', () => {
    writeFile('executable-data', Buffer.from('not elf or script'), 0o755)
    writeFile('game.pck', Buffer.from('not elf or script'), 0o755)

    expect(scanForExecutable(folder, 'linux')).toBeUndefined()
  })

  it('skips libraries, data, uninstallers, dotfiles and plain files', () => {
    writeFile('Game.so', ELF)
    writeFile('Game.so.1', ELF)
    writeFile('Game.dylib', ELF)
    writeFile('libfoo.a', ELF)
    writeFile('Game.o', ELF)
    writeFile('Game.dll', ELF)
    writeFile('Game.jar', ELF)
    writeFile('Game.love', ELF)
    writeFile('Game.bin', ELF)
    writeFile('UnityPlayer_s.debug', ELF)
    writeFile('index.html', SCRIPT)
    writeFile('unins000', ELF)
    writeFile('uninstall.sh', SCRIPT)
    writeFile('setup.sh', SCRIPT)
    writeFile('install.sh', SCRIPT)
    writeFile('.hidden', ELF)
    writeFile('readme.txt', 'not executable')
    writeFile('lib64/libfoo.so', ELF)

    expect(scanForExecutable(folder, 'linux')).toBeUndefined()
  })
})

describe('scanForExecutable on Windows and macOS', () => {
  it('keeps the Windows .exe pick and skips auxiliary executables', () => {
    writeFile('UnityCrashHandler64.exe', Buffer.alloc(9000))
    writeFile('Game.exe', Buffer.alloc(1000))

    expect(scanForExecutable(folder, 'windows')).toBe(join(folder, 'Game.exe'))
  })

  it('resolves the executable inside a macOS app bundle', () => {
    const inner = writeFile(
      'Game.app/Contents/MacOS/Game',
      Buffer.alloc(100),
      0o755
    )
    writeFile('Game.app/Contents/MacOS/helper', Buffer.alloc(900), 0o644)

    expect(scanForExecutable(folder, 'osx')).toBe(inner)
  })
})
