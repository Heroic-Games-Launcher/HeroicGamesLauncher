import { basename } from 'path'

export type ButlerdPlatformKey = 'windows' | 'linux' | 'osx'

export interface ButlerdVerdictCandidate {
  path: string
  size?: number
  depth?: number
  // butlerd flavor: 'linux'|'macos'|'windows'|'love'|'jar'|'html'|'script'|...
  flavor?: string
  arch?: string
  scriptInfo?: unknown
  // butlerd sets `symbols: true` for unstripped player builds. The server
  // upload metadata spells the field in snake_case.
  linuxInfo?: { symbols?: boolean }
  linux_info?: { symbols?: boolean }
}

export interface ButlerdVerdict {
  basePath?: string
  candidates?: ButlerdVerdictCandidate[]
}

// Non-game Windows exes commonly shipped alongside the actual binary.
// Catches Unity (UnityCrashHandler64.exe), Unreal (CrashReportClient.exe),
// Chromium (crashpad_handler.exe), generic *crash_report* variants, and
// installers/uninstallers. Without this, size-sorted picks can land on
// the crash handler instead of the game.
export const WINDOWS_AUX_EXE_RE = /uninst|crash(.?report|handler|pad)|setup/i

// Unity Linux builds ship `UnityPlayer_s.debug` / `LinuxPlayer_s.debug` next
// to the real entry point. Those are ELF debug shared objects, larger than
// the game binary, so a size-based pick launches the debug file and it
// crashes on start.
const DEBUG_SYMBOL_FILE_RE = /\.debug$/i

export function isDebugSymbolFile(path: string): boolean {
  return DEBUG_SYMBOL_FILE_RE.test(path)
}

function isDebugSymbolCandidate(candidate: ButlerdVerdictCandidate): boolean {
  return (
    candidate.linuxInfo?.symbols === true ||
    candidate.linux_info?.symbols === true ||
    isDebugSymbolFile(candidate.path)
  )
}

const FLAVOR_BY_KEY: Record<ButlerdPlatformKey, string> = {
  osx: 'macos',
  linux: 'linux',
  windows: 'windows'
}

const bySize = (a: ButlerdVerdictCandidate, b: ButlerdVerdictCandidate) =>
  (b.size ?? 0) - (a.size ?? 0)

// Entry-point scripts live at the top of the folder, so prefer the
// shallowest when there is more than one script candidate.
const byDepthThenSize = (
  a: ButlerdVerdictCandidate,
  b: ButlerdVerdictCandidate
) =>
  (a.depth ?? Infinity) - (b.depth ?? Infinity) || (b.size ?? 0) - (a.size ?? 0)

// butlerd reports a shebang script as flavor 'script', not 'linux'. The
// flavor alone is not enough: newer payloads also set scriptInfo, and the
// path ending in .sh covers older ones.
function isLinuxScript(candidate: ButlerdVerdictCandidate): boolean {
  if (candidate.flavor !== 'script') return false
  return (
    candidate.path.toLowerCase().endsWith('.sh') ||
    Boolean(candidate.scriptInfo)
  )
}

function pickLinuxCandidate(
  candidates: ButlerdVerdictCandidate[]
): ButlerdVerdictCandidate | undefined {
  const linux = candidates.filter(
    (c) => c.flavor === 'linux' && !isDebugSymbolCandidate(c)
  )
  if (linux.length > 0) return linux.slice().sort(bySize)[0]

  const scripts = candidates.filter(isLinuxScript)
  if (scripts.length > 0) return scripts.slice().sort(byDepthThenSize)[0]

  // Jar/love have no dedicated launch path yet, but they are still better
  // targets than game data. Never fall back to html or arbitrary files.
  const bundles = candidates.filter(
    (c) => c.flavor === 'jar' || c.flavor === 'love'
  )
  if (bundles.length > 0) return bundles.slice().sort(bySize)[0]

  return undefined
}

// Pick a launchable candidate from butlerd's verdict. Linux gets its own
// flavor order; Windows and macOS keep the previous behavior of preferring
// the native flavor and then the largest file.
export function pickLaunchCandidate(
  verdict: ButlerdVerdict | undefined,
  platformKey: ButlerdPlatformKey
): ButlerdVerdictCandidate | undefined {
  const candidates = verdict?.candidates ?? []
  if (candidates.length === 0) return undefined

  if (platformKey === 'linux') {
    return pickLinuxCandidate(candidates)
  }

  const desiredFlavor = FLAVOR_BY_KEY[platformKey]
  const native = candidates.filter((c) => c.flavor === desiredFlavor)
  const pool = native.length ? native : candidates
  // On Windows, butlerd can return e.g. UnityCrashHandler64.exe as the
  // largest candidate. Strip those out, but fall back to the unfiltered
  // pool if filtering would leave nothing to launch.
  const filtered =
    platformKey === 'windows'
      ? pool.filter((c) => !WINDOWS_AUX_EXE_RE.test(basename(c.path)))
      : pool
  const finalPool = filtered.length ? filtered : pool
  return finalPool.slice().sort(bySize)[0]
}
