import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync
} from 'graceful-fs'
import { tmpdir } from 'os'
import { join } from 'path'

import { logWarning } from 'backend/logger'
import { ensureExecutablePermission } from '../executable'

jest.mock('backend/logger', () => ({
  logWarning: jest.fn(),
  LogPrefix: { Itchio: 'Itchio' }
}))

let folder: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'itch-executable-'))
})

afterEach(() => {
  rmSync(folder, { recursive: true, force: true })
})

const modeOf = (path: string) => statSync(path).mode & 0o777

describe('ensureExecutablePermission', () => {
  it('sets 0o755 on Linux and is idempotent', () => {
    const file = join(folder, 'start.sh')
    writeFileSync(file, '#!/bin/sh\n')
    chmodSync(file, 0o644)

    ensureExecutablePermission(file, 'linux')
    expect(modeOf(file)).toBe(0o755)

    ensureExecutablePermission(file, 'linux')
    expect(modeOf(file)).toBe(0o755)
  })

  it('sets 0o755 on macOS binaries but skips .app bundles', () => {
    const binary = join(folder, 'Game')
    writeFileSync(binary, '')
    chmodSync(binary, 0o644)
    ensureExecutablePermission(binary, 'osx')
    expect(modeOf(binary)).toBe(0o755)

    const appBundle = join(folder, 'Game.app')
    mkdirSync(appBundle)
    chmodSync(appBundle, 0o700)
    ensureExecutablePermission(appBundle, 'osx')
    expect(modeOf(appBundle)).toBe(0o700)
  })

  it('does nothing on Windows or an unknown platform', () => {
    const file = join(folder, 'game.exe')
    writeFileSync(file, '')
    chmodSync(file, 0o644)

    ensureExecutablePermission(file, 'windows')
    ensureExecutablePermission(file, undefined)
    expect(modeOf(file)).toBe(0o644)
  })

  it('logs a warning when the chmod fails', () => {
    ensureExecutablePermission(join(folder, 'missing'), 'linux')

    expect(logWarning).toHaveBeenCalledWith(
      expect.stringContaining('could not make'),
      'Itchio'
    )
  })
})
