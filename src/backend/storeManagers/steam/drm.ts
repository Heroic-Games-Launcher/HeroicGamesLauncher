import {
  closeSync,
  existsSync,
  openSync,
  readSync,
  readdirSync
} from 'graceful-fs'
import { dirname } from 'path'
import type { SteamDrmInfo } from 'common/types/steam'

const PE_HEADER_SIZE = 16 * 1024

/** Section names of a Windows PE file, or undefined when it is not one. */
export function readPeSections(path: string): string[] | undefined {
  let fd: number | undefined
  try {
    fd = openSync(path, 'r')
    const buffer = Buffer.alloc(PE_HEADER_SIZE)
    const bytes = readSync(fd, buffer, 0, buffer.length, 0)
    if (bytes < 0x40) return undefined
    const header = buffer.subarray(0, bytes)
    if (header.readUInt16LE(0) !== 0x5a4d) return undefined

    const pe = header.readUInt32LE(0x3c)
    if (pe + 24 > header.length) return undefined
    if (header.toString('latin1', pe, pe + 4) !== 'PE\0\0') return undefined

    const sectionCount = header.readUInt16LE(pe + 6)
    const optionalSize = header.readUInt16LE(pe + 20)
    let offset = pe + 24 + optionalSize
    const sections: string[] = []
    for (let index = 0; index < sectionCount; index++) {
      if (offset + 8 > header.length) return undefined
      sections.push(
        header.toString('latin1', offset, offset + 8).replace(/\0+$/, '')
      )
      offset += 40
    }
    return sections
  } catch {
    return undefined
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

function hasFile(directory: string, name: string): boolean {
  try {
    return readdirSync(directory).some(
      (entry) => entry.toLowerCase() === name.toLowerCase()
    )
  } catch {
    return false
  }
}

function hasSteamApi(installPath: string, executable: string): boolean {
  const directories = new Set([installPath, dirname(executable)])
  for (const directory of directories) {
    if (
      hasFile(directory, 'steam_api.dll') ||
      hasFile(directory, 'steam_api64.dll')
    ) {
      return true
    }
  }
  return false
}

/** Steam DRM and Steamworks markers on an installed game's launch executable. */
export function detectSteamDrm(
  installPath: string,
  executable: string
): SteamDrmInfo {
  const steamworks = hasSteamApi(installPath, executable)
  if (!existsSync(executable)) {
    return { steamDrm: false, steamworks, scanned: false, storeChecked: false }
  }
  const sections = readPeSections(executable)
  if (!sections) {
    return { steamDrm: false, steamworks, scanned: false, storeChecked: false }
  }
  return {
    steamDrm: sections.some((section) => section.toLowerCase() === '.bind'),
    steamworks,
    scanned: true,
    storeChecked: false
  }
}
