import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { detectSteamDrm, readPeSections } from '../drm'

function peFile(sections: string[]): Buffer {
  const buffer = Buffer.alloc(1024)
  buffer.write('MZ', 0, 'latin1')
  const pe = 0x80
  buffer.writeUInt32LE(pe, 0x3c)
  buffer.write('PE\0\0', pe, 'latin1')
  buffer.writeUInt16LE(sections.length, pe + 6)
  buffer.writeUInt16LE(0xe0, pe + 20)
  let offset = pe + 24 + 0xe0
  for (const section of sections) {
    buffer.write(section, offset, 'latin1')
    offset += 40
  }
  return buffer
}

describe('Steam DRM detection', () => {
  let directory: string

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'heroic-drm-'))
  })

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true })
  })

  it('reads PE section names', () => {
    const executable = join(directory, 'game.exe')
    writeFileSync(executable, peFile(['.text', '.rdata']))
    expect(readPeSections(executable)).toEqual(['.text', '.rdata'])
  })

  it('finds the SteamStub .bind section', () => {
    const executable = join(directory, 'game.exe')
    writeFileSync(executable, peFile(['.text', '.bind']))
    expect(detectSteamDrm(directory, executable)).toMatchObject({
      steamDrm: true,
      scanned: true
    })
  })

  it('reports no Steam DRM without .bind', () => {
    const executable = join(directory, 'game.exe')
    writeFileSync(executable, peFile(['.text', '.rdata']))
    expect(detectSteamDrm(directory, executable)).toMatchObject({
      steamDrm: false,
      scanned: true
    })
  })

  it('detects Steamworks DLLs next to the executable', () => {
    const executable = join(directory, 'game.exe')
    writeFileSync(executable, peFile(['.text']))
    writeFileSync(join(directory, 'steam_api64.dll'), '')
    expect(detectSteamDrm(directory, executable)).toMatchObject({
      steamworks: true
    })
  })

  it('detects Steamworks in native Linux builds', () => {
    const executable = join(directory, 'bg3')
    writeFileSync(executable, Buffer.from('\x7fELF\x02\x01', 'latin1'))
    expect(detectSteamDrm(directory, executable)).toMatchObject({
      steamDrm: false,
      steamworks: false,
      scanned: true
    })
    writeFileSync(join(directory, 'libsteam_api.so'), '')
    expect(detectSteamDrm(directory, executable)).toMatchObject({
      steamworks: true,
      scanned: true
    })
  })

  it('does not scan other files', () => {
    const executable = join(directory, 'game.exe')
    writeFileSync(executable, 'not a PE')
    expect(detectSteamDrm(directory, executable)).toMatchObject({
      steamDrm: false,
      scanned: false
    })
  })
})
