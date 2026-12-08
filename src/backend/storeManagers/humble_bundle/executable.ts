import {
  chmodSync,
  closeSync,
  existsSync,
  openSync,
  readdirSync,
  readSync,
  statSync
} from 'graceful-fs'
import { basename, extname, join } from 'path'
import { LogPrefix, logError, logInfo, logWarning } from 'backend/logger'
import { HumbleInstallPlatform } from 'common/types/humble_bundle'

const EXE_BLOCKLIST = [
  /^unins\d*\.exe$/i,
  /^vc_redist[^/]*\.exe$/i,
  /^vcredist[^/]*\.exe$/i,
  /^dxsetup\.exe$/i,
  /^directx[^/]*\.exe$/i,
  /^dxwebsetup\.exe$/i,
  /^dotnetfx[^/]*\.exe$/i,
  /^ndp\d+[^/]*\.exe$/i,
  /^oalinst\.exe$/i,
  /^physx[^/]*\.exe$/i,
  /^ueprereqsetup[^/]*\.exe$/i,
  /^crashreport(er)?\.exe$/i,
  /^crashsender[^/]*\.exe$/i,
  /^7z\.exe$/i,
  /^setup\.exe$/i
]

const DIR_BLOCKLIST = [
  '_commonredist',
  'redist',
  'redistributable',
  'directx',
  'dotnet',
  'vcredist',
  '$_outputs',
  'support'
]

const SYSTEM_DIR_PATTERNS: RegExp[] = [
  /^common files( |$)/i,
  /^internet explorer$/i,
  /^windows( |$)/i,
  /^windowsapps$/i,
  /^windowspowershell$/i,
  /^microsoft( |\.|$)/i,
  /^reference assemblies$/i,
  /^uninstall information$/i,
  /^msbuild$/i
]

export function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function dirNameMatchesTitle(dirName: string, title: string): boolean {
  const a = normalizeForMatch(dirName)
  const b = normalizeForMatch(title)
  if (!a || !b) return false
  if (a === b) return true
  if (b.length >= 3 && a.includes(b)) return true
  if (a.length >= 3 && b.includes(a)) return true
  const tokens = b.split(' ').filter((token) => token.length > 2)
  return tokens.some((token) => a.includes(token))
}

export function isLikelyGameExe(filePath: string): boolean {
  const lowerPath = filePath.toLowerCase().replace(/\\/g, '/')
  if (DIR_BLOCKLIST.some((segment) => lowerPath.includes(`/${segment}/`))) {
    return false
  }
  return !EXE_BLOCKLIST.some((pattern) => pattern.test(basename(filePath)))
}

interface ExeCandidate {
  path: string
  size: number
  depth: number
}

function walkExes(dir: string, out: ExeCandidate[], depth = 0, maxDepth = 5) {
  if (depth > maxDepth) return
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (DIR_BLOCKLIST.includes(entry.name.toLowerCase())) continue
      walkExes(full, out, depth + 1, maxDepth)
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.exe')) {
      try {
        out.push({ path: full, size: statSync(full).size, depth })
      } catch {
        // ignore
      }
    }
  }
}

function dirContainsLikelyGameExe(dir: string): boolean {
  const candidates: ExeCandidate[] = []
  walkExes(dir, candidates, 0, 3)
  return candidates.some((candidate) => isLikelyGameExe(candidate.path))
}

export function pickGameInstallDir(
  before: Set<string>,
  after: Set<string>,
  title?: string
): string | undefined {
  const newDirs = Array.from(after).filter((path) => !before.has(path))
  if (!newDirs.length) return undefined

  const filtered = newDirs.filter(
    (path) =>
      !SYSTEM_DIR_PATTERNS.some((pattern) => pattern.test(basename(path)))
  )
  if (!filtered.length) return undefined

  const withGameExe = filtered.filter(dirContainsLikelyGameExe)
  const candidates = withGameExe.length ? withGameExe : filtered

  if (title) {
    const titleMatched = candidates.find((path) =>
      dirNameMatchesTitle(basename(path), title)
    )
    if (titleMatched) return titleMatched
  }

  return candidates.length === 1 ? candidates[0] : undefined
}

function tokensFromTitle(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2)
}

function findMacAppBundles(
  root: string,
  out: string[],
  depth = 0,
  maxDepth = 2
) {
  if (depth > maxDepth) return
  let entries
  try {
    entries = readdirSync(root, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const full = join(root, entry.name)
    if (entry.name.toLowerCase().endsWith('.app')) {
      out.push(full)
      continue
    }
    findMacAppBundles(full, out, depth + 1, maxDepth)
  }
}

function pickMacApp(bundles: string[], title?: string): string | undefined {
  if (!bundles.length) return undefined
  if (bundles.length === 1) return bundles[0]
  if (title) {
    const matched = bundles.find((bundle) =>
      dirNameMatchesTitle(basename(bundle, '.app'), title)
    )
    if (matched) return matched
  }
  return bundles
    .slice()
    .sort((a, b) => a.split('/').length - b.split('/').length)[0]
}

const MACHO_32 = [0xfeedface, 0xcefaedfe]
const MACHO_64 = [0xfeedfacf, 0xcffaedfe]
const FAT_MAGIC = 0xcafebabe
const FAT_MAGIC_64 = 0xcafebabf
const CPU_X86_64 = 0x01000007
const CPU_ARM64 = 0x0100000c

export function isThirtyTwoBitOnlyMachO(filePath: string): boolean {
  let descriptor: number | undefined
  try {
    descriptor = openSync(filePath, 'r')
    const header = Buffer.alloc(4096)
    const bytesRead = readSync(descriptor, header, 0, header.length, 0)
    if (bytesRead < 8) {
      return false
    }

    const magic = header.readUInt32BE(0)
    if (MACHO_32.includes(magic)) {
      return true
    }
    if (MACHO_64.includes(magic)) {
      return false
    }

    const isFat = magic === FAT_MAGIC
    const isFat64 = magic === FAT_MAGIC_64
    if (!isFat && !isFat64) {
      return false
    }

    const architectures = header.readUInt32BE(4)
    const entrySize = isFat64 ? 32 : 20
    for (let index = 0; index < architectures; index++) {
      const offset = 8 + index * entrySize
      if (offset + 4 > bytesRead) {
        break
      }
      const cpuType = header.readUInt32BE(offset)
      if (cpuType === CPU_X86_64 || cpuType === CPU_ARM64) {
        return false
      }
    }
    return true
  } catch {
    return false
  } finally {
    if (descriptor !== undefined) {
      closeSync(descriptor)
    }
  }
}

const LINUX_SKIP_DIRS = [
  'lib',
  'lib32',
  'lib64',
  'libs',
  'redist',
  '_commonredist',
  'directx',
  'dotnet',
  'support',
  'docs',
  'documentation'
]

const LINUX_SKIP_EXTENSIONS = [
  '.so',
  '.a',
  '.o',
  '.pak',
  '.dat',
  '.dll',
  '.exe',
  '.msi',
  '.png',
  '.jpg',
  '.jpeg',
  '.svg',
  '.ico',
  '.txt',
  '.md',
  '.json',
  '.xml',
  '.html',
  '.css',
  '.js',
  '.pdf',
  '.wav',
  '.ogg',
  '.mp3',
  '.desktop',
  '.ttf',
  '.otf',
  '.mo',
  '.po'
]

const LINUX_SKIP_NAMES = [
  'uninstall',
  'unins000',
  'steam_api',
  'steamclient',
  'steamerrorreporter',
  'chrome-sandbox',
  'crashpad_handler',
  'icudtl',
  'nw.pak',
  'libcef'
]

const ELF_MAGIC = Buffer.from([0x7f, 0x45, 0x4c, 0x46])

/**
 * Native Linux launchers are ELF binaries or scripts with a shebang. Humble
 * zips often lose the executable bit, so the file mode alone is not reliable.
 */
export function isNativeLinuxExecutable(filePath: string): boolean {
  let descriptor: number | undefined
  try {
    descriptor = openSync(filePath, 'r')
    const header = Buffer.alloc(4)
    const bytesRead = readSync(descriptor, header, 0, header.length, 0)
    if (bytesRead >= ELF_MAGIC.length && header.equals(ELF_MAGIC)) {
      return true
    }
    return bytesRead >= 2 && header[0] === 0x23 && header[1] === 0x21
  } catch {
    return false
  } finally {
    if (descriptor !== undefined) {
      closeSync(descriptor)
    }
  }
}

function shouldSkipLinuxDir(name: string): boolean {
  const lowerName = name.toLowerCase()
  return LINUX_SKIP_DIRS.includes(lowerName) || lowerName.endsWith('_data')
}

interface LinuxCandidate {
  path: string
  size: number
  depth: number
  executable: boolean
}

function isLikelyLinuxExecutable(filePath: string): boolean {
  const name = basename(filePath).toLowerCase()
  const extension = extname(name)
  const lowerPath = filePath.toLowerCase().replace(/\\/g, '/')

  if (LINUX_SKIP_DIRS.some((dir) => lowerPath.includes(`/${dir}/`))) {
    return false
  }
  if (name.includes('.so') || LINUX_SKIP_EXTENSIONS.includes(extension)) {
    return false
  }
  if (LINUX_SKIP_NAMES.some((skip) => name.includes(skip))) {
    return false
  }
  if (name.endsWith('.sh') || name.endsWith('.appimage')) {
    return true
  }
  if (isNativeLinuxExecutable(filePath)) {
    return true
  }

  try {
    const stats = statSync(filePath)
    return (stats.mode & 0o111) !== 0
  } catch {
    return false
  }
}

function walkLinuxFiles(
  dir: string,
  out: LinuxCandidate[],
  depth = 0,
  maxDepth = 5
) {
  if (depth > maxDepth) return
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (shouldSkipLinuxDir(entry.name)) continue
      walkLinuxFiles(full, out, depth + 1, maxDepth)
    } else if (entry.isFile()) {
      try {
        const stats = statSync(full)
        out.push({
          path: full,
          size: stats.size,
          depth,
          executable: (stats.mode & 0o111) !== 0
        })
      } catch {
        // ignore stale links
      }
    }
  }
}

function findLinuxExecutable(
  installPath: string,
  title?: string
): string | undefined {
  const candidates: LinuxCandidate[] = []
  walkLinuxFiles(installPath, candidates)

  const filtered = candidates.filter((candidate) =>
    isLikelyLinuxExecutable(candidate.path)
  )
  if (!filtered.length) {
    logError(
      `findGameExecutable: no launchable file found under ${installPath}`,
      LogPrefix.HumbleBundle
    )
    return undefined
  }

  // Prefer real ELF/script launchers over data files that happen to have the
  // executable bit set (common in Unity game zips).
  const nativeExecutables = filtered.filter((candidate) =>
    isNativeLinuxExecutable(candidate.path)
  )
  const pool = nativeExecutables.length ? nativeExecutables : filtered

  const titleTokens = title ? tokensFromTitle(title) : []
  const scored = pool.map((candidate) => {
    const lowerName = basename(candidate.path).toLowerCase()
    const tokenMatches = titleTokens.filter((token) =>
      lowerName.includes(token)
    ).length
    const launcher =
      lowerName.endsWith('.sh') || lowerName.endsWith('.appimage')
    return {
      ...candidate,
      score:
        tokenMatches * 1000 +
        (launcher ? 300 : 0) +
        (candidate.executable ? 200 : 0) -
        candidate.depth * 10 +
        Math.min(candidate.size / 1_000_000, 50)
    }
  })

  scored.sort((a, b) => b.score - a.score)
  const selected = scored[0].path
  try {
    chmodSync(selected, 0o755)
  } catch {
    // launchGame chmods again if needed
  }
  logInfo(
    [`Picked ${selected} from ${scored.length} Linux candidate(s)`],
    LogPrefix.HumbleBundle
  )
  return selected
}

export function findGameExecutable(
  installPath: string,
  title?: string,
  platform: HumbleInstallPlatform = 'windows'
): string | undefined {
  if (!existsSync(installPath)) {
    logError(
      `findGameExecutable: install path does not exist: ${installPath}`,
      LogPrefix.HumbleBundle
    )
    return undefined
  }

  try {
    if (statSync(installPath).isFile()) {
      return installPath
    }
  } catch {
    // fall through to the directory scan
  }

  if (platform === 'linux') {
    return findLinuxExecutable(installPath, title)
  }

  if (platform === 'osx') {
    const normalized = installPath.replace(/[\\/]+$/, '')
    let picked: string | undefined

    if (normalized.toLowerCase().endsWith('.app')) {
      picked = normalized
    } else {
      const bundles: string[] = []
      findMacAppBundles(installPath, bundles)
      picked = pickMacApp(bundles, title)
    }

    if (!picked) {
      logError(
        `findGameExecutable: no .app bundle found under ${installPath}`,
        LogPrefix.HumbleBundle
      )
      return undefined
    }
    const macOsDir = join(picked, 'Contents', 'MacOS')
    try {
      const inner = readdirSync(macOsDir).filter(
        (name) => !name.startsWith('.')
      )
      if (inner.length) {
        return join(macOsDir, inner[0])
      }
    } catch (error) {
      logWarning(
        [`Could not read Contents/MacOS in ${picked}:`, error],
        LogPrefix.HumbleBundle
      )
    }
    return picked
  }

  const candidates: ExeCandidate[] = []
  walkExes(installPath, candidates)

  if (!candidates.length) {
    logError(
      `findGameExecutable: zero .exe files found under ${installPath}`,
      LogPrefix.HumbleBundle
    )
    return undefined
  }

  const filtered = candidates.filter((candidate) =>
    isLikelyGameExe(candidate.path)
  )
  if (!filtered.length) {
    logError(
      `findGameExecutable: all candidates filtered out for ${installPath}`,
      LogPrefix.HumbleBundle
    )
    return undefined
  }

  const titleTokens = title ? tokensFromTitle(title) : []
  const scored = filtered.map((candidate) => {
    const lowerName = basename(candidate.path).toLowerCase()
    const tokenMatches = titleTokens.filter((token) =>
      lowerName.includes(token)
    ).length
    return {
      ...candidate,
      score:
        tokenMatches * 1000 -
        candidate.depth * 10 +
        Math.min(candidate.size / 1_000_000, 50)
    }
  })

  scored.sort((a, b) => b.score - a.score)
  logInfo(
    [`Picked ${scored[0].path} from ${scored.length} candidate(s)`],
    LogPrefix.HumbleBundle
  )
  return scored[0].path
}
