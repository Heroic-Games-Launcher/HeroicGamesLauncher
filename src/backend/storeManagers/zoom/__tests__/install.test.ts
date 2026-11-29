import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'graceful-fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { linuxInstallerPath, resolveStartScript } from '../install'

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

  it('returns undefined when start.sh is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))

    expect(resolveStartScript(root)).toBeUndefined()

    rmSync(root, { recursive: true, force: true })
  })
})
