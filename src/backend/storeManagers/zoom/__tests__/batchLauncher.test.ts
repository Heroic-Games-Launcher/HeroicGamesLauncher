import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findBatchLauncher } from '../install'

describe('findBatchLauncher', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'zoom-launcher-'))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('prefers the launch batch file over other batches and exes', () => {
    writeFileSync(join(dir, 'setup.bat'), '')
    writeFileSync(join(dir, 'Launch The Colony (DOS).bat'), '')
    writeFileSync(join(dir, 'unins000.bat'), '')
    writeFileSync(join(dir, 'scummvm.exe'), '')

    expect(findBatchLauncher(dir)).toBe('Launch The Colony (DOS).bat')
  })

  it('returns any non-uninstall batch when none is named launch', () => {
    writeFileSync(join(dir, 'Play Game.bat'), '')
    writeFileSync(join(dir, 'unins000.bat'), '')

    expect(findBatchLauncher(dir)).toBe('Play Game.bat')
  })

  it('returns undefined when there is no batch file', () => {
    writeFileSync(join(dir, 'game.exe'), '')

    expect(findBatchLauncher(dir)).toBeUndefined()
  })
})
