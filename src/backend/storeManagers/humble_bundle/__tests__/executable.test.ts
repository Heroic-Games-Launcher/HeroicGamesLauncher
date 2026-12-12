import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from 'graceful-fs'
import { tmpdir } from 'os'
import { join } from 'path'

jest.mock('backend/logger', () => ({
  LogPrefix: { HumbleBundle: 'HumbleBundle' },
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn()
}))

import {
  dirNameMatchesTitle,
  findGameExecutable,
  isLikelyGameExe,
  isNativeLinuxExecutable,
  isThirtyTwoBitOnlyMachO,
  normalizeForMatch,
  pickGameInstallDir
} from '../executable'

function createGameDirs(files: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'heroic-humble-test-'))
  for (const file of files) {
    const full = join(root, file)
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, '')
  }
  return root
}

describe('humble executable detection', () => {
  const roots: string[] = []

  afterAll(() => {
    for (const root of roots) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  function makeRoot(files: string[]) {
    const root = createGameDirs(files)
    roots.push(root)
    return root
  }

  test('normalizeForMatch drops punctuation and parentheticals', () => {
    expect(normalizeForMatch('Hades II (Early Access)')).toBe('hades ii')
    expect(normalizeForMatch('  BATMAN: Arkham  ')).toBe('batman arkham')
  })

  test('dirNameMatchesTitle matches normalized names and tokens', () => {
    expect(dirNameMatchesTitle('Hades II', 'Hades II (Early Access)')).toBe(
      true
    )
    expect(dirNameMatchesTitle('Portal 2', 'Hades II')).toBe(false)
    expect(dirNameMatchesTitle('A', 'Unknown Game')).toBe(false)
  })

  test('isLikelyGameExe filters installers and redistributables', () => {
    expect(isLikelyGameExe('/games/Hades/Hades2.exe')).toBe(true)
    expect(isLikelyGameExe('/games/Hades/unins000.exe')).toBe(false)
    expect(isLikelyGameExe('/games/Hades/setup.exe')).toBe(false)
    expect(isLikelyGameExe('/games/Hades/_CommonRedist/dxsetup.exe')).toBe(
      false
    )
  })

  test('pickGameInstallDir picks the title match and ignores system dirs', () => {
    const root = makeRoot(['Common Files/shared.dll', 'Hades II/Hades2.exe'])
    const before = new Set<string>()
    const after = new Set([join(root, 'Common Files'), join(root, 'Hades II')])

    expect(pickGameInstallDir(before, after, 'Hades II')).toBe(
      join(root, 'Hades II')
    )
  })

  test('pickGameInstallDir refuses to guess when ambiguous', () => {
    const root = makeRoot(['A/file.txt', 'B/file.txt'])
    const after = new Set([join(root, 'A'), join(root, 'B')])
    expect(pickGameInstallDir(new Set(), after, 'Unknown Game')).toBeUndefined()
  })

  test('findGameExecutable prefers a game exe over uninstallers', () => {
    const root = makeRoot([
      'Hades2.exe',
      'unins000.exe',
      '_CommonRedist/dxsetup.exe'
    ])
    expect(findGameExecutable(root, 'Hades II')).toBe(join(root, 'Hades2.exe'))
  })

  test('findGameExecutable returns undefined for a missing path', () => {
    expect(findGameExecutable('/does/not/exist')).toBeUndefined()
  })

  test('findGameExecutable picks a native Linux launcher', () => {
    const root = makeRoot([
      'Game/Game',
      'Game/Game.sh',
      'Game/lib/libfoo.so',
      'Game/readme.txt'
    ])
    chmodSync(join(root, 'Game/Game'), 0o755)
    chmodSync(join(root, 'Game/Game.sh'), 0o755)

    expect(findGameExecutable(join(root, 'Game'), 'Game', 'linux')).toBe(
      join(root, 'Game/Game.sh')
    )
  })

  test('isNativeLinuxExecutable reads the contents instead of the mode', () => {
    const root = makeRoot(['Game/elf', 'Game/script', 'Game/data'])
    writeFileSync(
      join(root, 'Game/elf'),
      Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 0, 0])
    )
    writeFileSync(join(root, 'Game/script'), '#!/bin/sh\necho hi\n')
    writeFileSync(join(root, 'Game/data'), Buffer.alloc(600_000))
    chmodSync(join(root, 'Game/data'), 0o755)

    expect(isNativeLinuxExecutable(join(root, 'Game/elf'))).toBe(true)
    expect(isNativeLinuxExecutable(join(root, 'Game/script'))).toBe(true)
    expect(isNativeLinuxExecutable(join(root, 'Game/data'))).toBe(false)
  })

  test('findGameExecutable prefers a Unity launcher without the executable bit', () => {
    const root = makeRoot(['Game/Game.x86_64', 'Game/Game_Data/level0'])
    writeFileSync(
      join(root, 'Game/Game.x86_64'),
      Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 0, 0])
    )
    chmodSync(join(root, 'Game/Game.x86_64'), 0o644)
    writeFileSync(join(root, 'Game/Game_Data/level0'), Buffer.alloc(600_000))
    chmodSync(join(root, 'Game/Game_Data/level0'), 0o755)

    expect(findGameExecutable(join(root, 'Game'), 'Game', 'linux')).toBe(
      join(root, 'Game/Game.x86_64')
    )
  })

  test('findGameExecutable prefers native binaries over executable data', () => {
    const root = makeRoot(['Game/Game', 'Game/payload.bin'])
    writeFileSync(
      join(root, 'Game/Game'),
      Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 0, 0])
    )
    writeFileSync(join(root, 'Game/payload.bin'), Buffer.alloc(600_000))
    chmodSync(join(root, 'Game/payload.bin'), 0o755)

    expect(findGameExecutable(join(root, 'Game'), 'Game', 'linux')).toBe(
      join(root, 'Game/Game')
    )
  })

  test('isThirtyTwoBitOnlyMachO detects 32-bit and fat binaries', () => {
    const root = makeRoot([])
    const write = (name: string, bytes: number[]) => {
      const target = join(root, name)
      writeFileSync(target, Buffer.from(bytes))
      return target
    }

    expect(
      isThirtyTwoBitOnlyMachO(
        write('i386', [0xce, 0xfa, 0xed, 0xfe, 0, 0, 0, 0])
      )
    ).toBe(true)
    expect(
      isThirtyTwoBitOnlyMachO(
        write('x86_64', [0xcf, 0xfa, 0xed, 0xfe, 0, 0, 0, 0])
      )
    ).toBe(false)
    expect(
      isThirtyTwoBitOnlyMachO(
        write('elf', [0x7f, 0x45, 0x4c, 0x46, 0, 0, 0, 0])
      )
    ).toBe(false)
    expect(
      isThirtyTwoBitOnlyMachO(
        write(
          'fat-i386',
          [
            0xca, 0xfe, 0xba, 0xbe, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00,
            0x07
          ]
        )
      )
    ).toBe(true)
    expect(
      isThirtyTwoBitOnlyMachO(
        write(
          'fat-x86_64',
          [
            0xca, 0xfe, 0xba, 0xbe, 0x00, 0x00, 0x00, 0x01, 0x01, 0x00, 0x00,
            0x07
          ]
        )
      )
    ).toBe(false)
  })

  test('findGameExecutable accepts an .app bundle as the import path', () => {
    const root = makeRoot(['Everything.app/Contents/MacOS/Everything'])
    expect(
      findGameExecutable(join(root, 'Everything.app'), 'Everything', 'osx')
    ).toBe(join(root, 'Everything.app/Contents/MacOS/Everything'))
  })

  test('findGameExecutable finds an .app inside the import folder', () => {
    const root = makeRoot(['Everything.app/Contents/MacOS/Everything'])
    expect(findGameExecutable(root, 'Everything', 'osx')).toBe(
      join(root, 'Everything.app/Contents/MacOS/Everything')
    )
  })

  test('findGameExecutable accepts the executable file as the import path', () => {
    const root = makeRoot(['Everything.app/Contents/MacOS/Everything'])
    expect(
      findGameExecutable(
        join(root, 'Everything.app/Contents/MacOS/Everything'),
        'Everything',
        'osx'
      )
    ).toBe(join(root, 'Everything.app/Contents/MacOS/Everything'))
  })

  test('findGameExecutable skips uninstallers on Linux', () => {
    const root = makeRoot(['Game/uninstall.sh', 'Game/game.sh'])
    chmodSync(join(root, 'Game/uninstall.sh'), 0o755)
    chmodSync(join(root, 'Game/game.sh'), 0o755)

    expect(findGameExecutable(join(root, 'Game'), 'Game', 'linux')).toBe(
      join(root, 'Game/game.sh')
    )
  })
})
