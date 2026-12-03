import { existsSync, readdirSync, statSync } from 'graceful-fs'
import { join } from 'node:path'

export const linuxInstallerPath = (downloadRoot: string, filename: string) =>
  join(downloadRoot, filename)

export function resolveStartScript(gamePath: string): string | undefined {
  const candidate = join(gamePath, 'start.sh')

  return existsSync(candidate) ? candidate : undefined
}

// Multi-file Linux builds extract in place, so start.sh can end up either at
// the install root or inside a single top-level directory from the archive.
export function findStartScript(installPath: string): string | undefined {
  const atRoot = resolveStartScript(installPath)
  if (atRoot) {
    return atRoot
  }

  const directories = readdirSync(installPath).filter(
    (entry) =>
      entry !== 'extras' && statSync(join(installPath, entry)).isDirectory()
  )

  if (directories.length !== 1) {
    return undefined
  }

  return resolveStartScript(join(installPath, directories[0]))
}

// ScummVM packages keep the engine either at the install root or one folder
// down (ScummVM/scummvm.exe), and launch it through a batch file.
function hasScummvmExecutable(installPath: string): boolean {
  let entries: string[] = []
  try {
    entries = readdirSync(installPath)
  } catch {
    return false
  }

  if (entries.some((entry) => entry.toLowerCase() === 'scummvm.exe')) {
    return true
  }

  return entries.some((entry) => {
    try {
      return readdirSync(join(installPath, entry)).some(
        (child) => child.toLowerCase() === 'scummvm.exe'
      )
    } catch {
      return false
    }
  })
}

// DOS/ScummVM packages ship .bat launchers (often with the game id as an
// argument). Running the raw scummvm.exe opens the launcher instead of the
// game, so prefer a top-level batch launcher when present. Batches that only
// configure or register the game are not launchers and must not be picked,
// except inside ScummVM packages where any non-installer batch is a launcher.
export function findBatchLauncher(installPath: string): string | undefined {
  const entries = readdirSync(installPath, { withFileTypes: true })

  const batches = entries
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.toLowerCase().endsWith('.bat') &&
        !/unins|setup|install/i.test(entry.name)
    )
    .map((entry) => entry.name)

  const named = batches.find((name) => /launch|play|start/i.test(name))
  if (named) return named

  return hasScummvmExecutable(installPath) ? batches[0] : undefined
}

interface BatchLauncher {
  executable: string
  args: string[]
}

// Lines that inspect files or control the script, not launch the game
const SCRIPT_CONTROL =
  /^\s*@?(rem\b|::|echo\b|set\b|if\b|goto\b|call\b|cd\b|pushd\b|popd\b|title\b|pause\b|exit\b|copy\b|del\b|ren\b|move\b|mkdir\b|md\b)/i

function tokensOf(line: string): string[] {
  return [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(
    (match) => match[1] ?? match[2]
  )
}

// Parses the simple launchers Zoom ships for DOS/ScummVM games, e.g.
//   start .\\ScummVM\\scummvm.exe --zoom-splash=black -c "game.ini" gameid
// Control-flow lines and unresolved %VARIABLES% are refused so the caller can
// fall back to running the batch through cmd.
export function parseBatchLauncher(content: string): BatchLauncher | undefined {
  const lines = content.split(/\r?\n/)

  for (const line of lines) {
    if (!/\.exe/i.test(line) || SCRIPT_CONTROL.test(line)) {
      continue
    }

    const spawned = line
      .replace(/^\s*@/, '')
      .replace(/^\s*start\s+(\/wait\s+)?/i, '')
      .replace(/^\s*""\s+/, '')
      .replace(/^\s*"[^"]*"\s+(?=")/, '')

    const tokens = tokensOf(spawned).filter(Boolean)
    if (!tokens.length) continue

    const executable = tokens[0]
    if (!executable.toLowerCase().endsWith('.exe')) continue
    if (/%[^%]+%/.test(executable)) continue
    // Drive-absolute and UNC targets cannot be resolved against the install
    // folder; leave the batch to Wine instead of launching a wrong path.
    if (/^[a-z]:[\\/]/i.test(executable) || executable.startsWith('\\\\')) {
      return undefined
    }

    const args = tokens.slice(1)
    if (args.some((arg) => /%[^%]+%/.test(arg))) continue

    return {
      executable: executable.replaceAll('\\', '/').replace(/^\.\//, ''),
      args
    }
  }

  return undefined
}

// Zoom archives can differ from their launchers in case (ScummVM/ vs
// scummvm/). Linux cwd lookups are case-sensitive, so resolve each segment
// against the real directory entries before spawning.
export function resolveCaseInsensitivePath(
  baseDir: string,
  relativePath: string
): string | undefined {
  const segments = relativePath.replaceAll('\\', '/').split('/').filter(Boolean)

  if (!segments.length) return undefined

  const resolved: string[] = []
  let current = baseDir

  for (const segment of segments) {
    let entries: string[]
    try {
      entries = readdirSync(current)
    } catch {
      return undefined
    }

    const match = entries.find(
      (entry) => entry.toLowerCase() === segment.toLowerCase()
    )
    if (!match) return undefined

    resolved.push(match)
    current = join(current, match)
  }

  return resolved.join('/')
}
