import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'graceful-fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  findStartScript,
  linuxInstallerPath,
  resolveStartScript
} from '../install'

describe('zoom linux install paths', () => {
  it('reads the installer from the download root', () => {
    expect(linuxInstallerPath('/games/.zoom-download', 'game.tar.xz')).toBe(
      '/games/.zoom-download/game.tar.xz'
    )
  })

  it('finds start.sh in the extracted game folder', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))
    const gamePath = join(root, 'game')
    mkdirSync(gamePath)
    writeFileSync(join(gamePath, 'start.sh'), '')

    expect(resolveStartScript(gamePath)).toBe(join(gamePath, 'start.sh'))

    rmSync(root, { recursive: true, force: true })
  })

  it('finds start.sh inside a single extracted folder', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))
    const gamePath = join(root, 'Game')
    mkdirSync(gamePath)
    writeFileSync(join(gamePath, 'start.sh'), '')

    expect(findStartScript(root)).toBe(join(gamePath, 'start.sh'))

    rmSync(root, { recursive: true, force: true })
  })

  it('ignores the extras folder when looking for the game', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))
    mkdirSync(join(root, 'extras'))
    writeFileSync(join(root, 'start.sh'), '')

    expect(findStartScript(root)).toBe(join(root, 'start.sh'))

    rmSync(root, { recursive: true, force: true })
  })

  it('does not guess between several top-level folders', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))
    mkdirSync(join(root, 'one'))
    mkdirSync(join(root, 'two'))

    expect(findStartScript(root)).toBeUndefined()

    rmSync(root, { recursive: true, force: true })
  })

  it('returns undefined when start.sh is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))

    expect(resolveStartScript(root)).toBeUndefined()

    rmSync(root, { recursive: true, force: true })
  })
})
