import AdmZip from 'adm-zip'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'graceful-fs'
import { tmpdir } from 'os'
import { join } from 'path'

jest.mock('backend/logger', () => ({
  LogPrefix: { HumbleBundle: 'HumbleBundle' },
  logInfo: jest.fn()
}))

import { detectArchiveKind, extractMojoSetupBundle } from '../archives'

function createMojoSetupBundle(root: string): string {
  const zip = new AdmZip()
  zip.addFile('data/game.sh', Buffer.from('#!/bin/sh\necho hello\n'))
  zip.addFile('data/Content/level.bin', Buffer.from('level-data'))
  zip.addFile('scripts/mojosetup_mainline.luac', Buffer.from('lua'))
  zip.addFile('guis/libmojosetupgui_gtkplus2.so', Buffer.from('gui'))

  const prefix = Buffer.concat([
    Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]),
    Buffer.alloc(248, 0)
  ])
  const archivePath = join(root, 'mojosetup-game-bin')
  writeFileSync(archivePath, Buffer.concat([prefix, zip.toBuffer()]))
  return archivePath
}

describe('humble archives', () => {
  let root: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'heroic-humble-archives-'))
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  test('detectArchiveKind reads the file contents', () => {
    const archivePath = createMojoSetupBundle(root)
    expect(detectArchiveKind(archivePath)).toBe('elf')

    const zipPath = join(root, 'game.zip')
    const zip = new AdmZip()
    zip.addFile('game.txt', Buffer.from('hi'))
    writeFileSync(zipPath, zip.toBuffer())
    expect(detectArchiveKind(zipPath)).toBe('zip')

    const scriptPath = join(root, 'game.sh')
    writeFileSync(scriptPath, '#!/bin/sh\necho hi\n')
    expect(detectArchiveKind(scriptPath)).toBe('script')
  })

  test('extracts the data payload from a MojoSetup bundle', async () => {
    const archivePath = createMojoSetupBundle(root)
    const installPath = join(root, 'install')

    await expect(
      extractMojoSetupBundle(archivePath, installPath)
    ).resolves.toBe(true)

    expect(readFileSync(join(installPath, 'game.sh'), 'utf8')).toBe(
      '#!/bin/sh\necho hello\n'
    )
    expect(readFileSync(join(installPath, 'Content/level.bin'), 'utf8')).toBe(
      'level-data'
    )
    expect(existsSync(join(installPath, 'scripts'))).toBe(false)
    expect(existsSync(join(installPath, 'guis'))).toBe(false)
    expect(existsSync(`${archivePath}.payload.zip`)).toBe(false)
  })

  test('ignores files that are not MojoSetup bundles', async () => {
    const zipPath = join(root, 'game.zip')
    const zip = new AdmZip()
    zip.addFile('data/game.sh', Buffer.from('hi'))
    writeFileSync(zipPath, zip.toBuffer())

    await expect(
      extractMojoSetupBundle(zipPath, join(root, 'install-zip'))
    ).resolves.toBe(false)

    const elfPath = join(root, 'game.elf')
    writeFileSync(
      elfPath,
      Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46])])
    )
    await expect(
      extractMojoSetupBundle(elfPath, join(root, 'install-elf'))
    ).resolves.toBe(false)
  })
})
