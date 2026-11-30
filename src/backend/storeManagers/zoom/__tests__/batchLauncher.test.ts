import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findBatchLauncher, parseBatchLauncher } from '../install'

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

  it('ignores setup and uninstall batches', () => {
    writeFileSync(join(dir, 'setup.bat'), '')
    writeFileSync(join(dir, 'unins000.bat'), '')

    expect(findBatchLauncher(dir)).toBeUndefined()
  })

  it('returns undefined when there is no batch file', () => {
    writeFileSync(join(dir, 'game.exe'), '')

    expect(findBatchLauncher(dir)).toBeUndefined()
  })

  it('ignores batch files inside subfolders', () => {
    mkdirSync(join(dir, 'ScummVM'))
    writeFileSync(join(dir, 'ScummVM', 'Launch Game.bat'), '')

    expect(findBatchLauncher(dir)).toBeUndefined()
  })
})

describe('parseBatchLauncher', () => {
  it('extracts the target and arguments from a Zoom launcher', () => {
    const line =
      'start .\\ScummVM\\scummvm.exe --zoom-splash=black --no-console -c "thecolony.ini" colony'

    expect(parseBatchLauncher(line)).toEqual({
      executable: 'ScummVM/scummvm.exe',
      args: [
        '--zoom-splash=black',
        '--no-console',
        '-c',
        'thecolony.ini',
        'colony'
      ]
    })
  })

  it('handles a quoted executable with spaces', () => {
    const line = 'start "" ".\\Game Files\\My Game.exe" -windowed'

    expect(parseBatchLauncher(line)).toEqual({
      executable: 'Game Files/My Game.exe',
      args: ['-windowed']
    })
  })

  it('returns undefined when there is no executable', () => {
    expect(parseBatchLauncher('echo hello')).toBeUndefined()
  })

  it('skips checks and only parses the launch line', () => {
    const script = [
      '@echo off',
      'if not exist "ScummVM\\scummvm.exe" goto missing',
      'cd /d "%~dp0"',
      'start "" "ScummVM\\scummvm.exe" -c "game.ini" gameid',
      'exit',
      ':missing'
    ].join('\r\n')

    expect(parseBatchLauncher(script)).toEqual({
      executable: 'ScummVM/scummvm.exe',
      args: ['-c', 'game.ini', 'gameid']
    })
  })

  it('refuses arguments with unresolved variables so cmd can run the batch', () => {
    expect(
      parseBatchLauncher('scummvm.exe -c "%GAME%.ini" gameid')
    ).toBeUndefined()
  })

  it('parses a quoted executable without a start prefix', () => {
    expect(parseBatchLauncher('"ScummVM\\scummvm.exe" --no-console')).toEqual({
      executable: 'ScummVM/scummvm.exe',
      args: ['--no-console']
    })
  })
})
