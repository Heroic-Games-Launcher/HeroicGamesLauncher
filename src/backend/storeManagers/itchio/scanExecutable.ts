import {
  closeSync,
  existsSync,
  lstatSync,
  openSync,
  readSync,
  readdirSync
} from 'graceful-fs'
import { join } from 'path'

import { WINDOWS_AUX_EXE_RE, isDebugSymbolFile } from './launchCandidate'
import type { ButlerdPlatformKey } from './launchCandidate'

const MAX_SCAN_DEPTH = 4
const LINUX_EXCLUDED_EXTENSIONS = [
  '.so',
  '.dylib',
  '.dll',
  '.a',
  '.o',
  '.dat',
  '.pak',
  '.pck',
  '.jar',
  '.love',
  '.html',
  '.bin'
]
// Installers are auxiliary files too; without this a top-level install.sh
// can beat the real binary deeper in the tree.
const LINUX_AUXILIARY_RE = /^(install|setup|unins)/i

type ExecutableHit = {
  path: string
  size: number
  depth: number
  isShellScript: boolean
}

// `.app` is a directory; spawn() needs the inner Mach-O at
// Contents/MacOS/<bin>. Returns the largest executable-bit file there
// (helpers are usually small).
export function resolveAppBundleExecutable(
  appBundlePath: string
): { path: string; size: number } | undefined {
  const macOsDir = join(appBundlePath, 'Contents', 'MacOS')
  let entries: string[]
  try {
    entries = readdirSync(macOsDir)
  } catch {
    return undefined
  }
  let best: { path: string; size: number } | undefined
  for (const name of entries) {
    if (name.startsWith('.')) continue
    const full = join(macOsDir, name)
    try {
      const s = lstatSync(full)
      if (s.isSymbolicLink()) continue
      if (!s.isFile() || (s.mode & 0o111) === 0) continue
      if (!best || s.size > best.size) best = { path: full, size: s.size }
    } catch {
      /* ignore */
    }
  }
  return best
}

// Linux uploads often ship assets and shared libraries next to the real
// entry point, so a size-sorted walk picks the wrong file. Keep only ELF
// binaries and shebang scripts, and skip the usual library/data folders.
function isLinuxExecutableContent(path: string): boolean {
  let fd: number | undefined
  try {
    fd = openSync(path, 'r')
    const header = Buffer.alloc(256)
    const bytes = readSync(fd, header, 0, header.length, 0)
    if (bytes >= 4) {
      const isElf =
        header[0] === 0x7f &&
        header[1] === 0x45 &&
        header[2] === 0x4c &&
        header[3] === 0x46
      if (isElf) return true
    }
    if (bytes < 2 || header[0] !== 0x23 || header[1] !== 0x21) return false
    let i = 2
    while (i < bytes && (header[i] === 0x20 || header[i] === 0x09)) i++
    // Require an absolute interpreter path: "#!RP6502" is not a script.
    return i < bytes && header[i] === 0x2f
  } catch {
    return false
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd)
      } catch {
        /* ignore */
      }
    }
  }
}

function isExcludedLinuxLibraryDir(name: string): boolean {
  return /^lib(?:s|32|64|x32)?$/i.test(name)
}

function isExcludedLinuxFile(name: string): boolean {
  const lower = name.toLowerCase()
  if (LINUX_AUXILIARY_RE.test(lower)) return true
  if (isDebugSymbolFile(lower)) return true
  if (lower.includes('.so.')) return true
  return LINUX_EXCLUDED_EXTENSIONS.some((extension) =>
    lower.endsWith(extension)
  )
}

function compareLinuxHits(a: ExecutableHit, b: ExecutableHit): number {
  return (
    a.depth - b.depth ||
    b.size - a.size ||
    Number(b.isShellScript) - Number(a.isShellScript)
  )
}

// Walked only when butlerd's verdict is empty.
export function scanForExecutable(
  folder: string,
  platformKey: ButlerdPlatformKey
): string | undefined {
  if (!folder || !existsSync(folder)) return undefined
  const hits: ExecutableHit[] = []

  const walk = (dir: string, depth: number): void => {
    let entries: string[]
    try {
      entries = readdirSync(dir)
    } catch {
      return
    }
    for (const name of entries) {
      if (platformKey === 'linux' && name.startsWith('.')) continue
      const full = join(dir, name)
      let s: ReturnType<typeof lstatSync>
      try {
        s = lstatSync(full)
      } catch {
        continue
      }
      if (s.isSymbolicLink()) continue
      if (s.isDirectory()) {
        if (platformKey === 'osx' && name.endsWith('.app')) {
          const inner = resolveAppBundleExecutable(full)
          if (inner) {
            hits.push({
              path: inner.path,
              size: inner.size,
              depth,
              isShellScript: false
            })
          }
          continue
        }
        if (
          depth < MAX_SCAN_DEPTH &&
          !(platformKey === 'linux' && isExcludedLinuxLibraryDir(name))
        ) {
          walk(full, depth + 1)
        }
        continue
      }
      if (!s.isFile()) continue

      if (platformKey === 'windows') {
        if (!name.toLowerCase().endsWith('.exe')) continue
        if (WINDOWS_AUX_EXE_RE.test(name)) continue
        hits.push({
          path: full,
          size: s.size,
          depth,
          isShellScript: false
        })
      } else if (platformKey === 'linux') {
        if (isExcludedLinuxFile(name)) continue
        if (!isLinuxExecutableContent(full)) continue
        hits.push({
          path: full,
          size: s.size,
          depth,
          isShellScript: name.toLowerCase().endsWith('.sh')
        })
      }
    }
  }

  walk(folder, 0)
  if (hits.length === 0) return undefined
  const sorted =
    platformKey === 'linux'
      ? hits.slice().sort(compareLinuxHits)
      : hits.slice().sort((a, b) => b.size - a.size)
  return sorted[0].path
}
