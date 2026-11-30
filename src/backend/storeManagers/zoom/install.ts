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

// DOS/ScummVM packages ship .bat launchers (often with the game id as an
// argument). Running the raw scummvm.exe opens the launcher instead of the
// game, so prefer a top-level batch launcher when present.
export function findBatchLauncher(installPath: string): string | undefined {
  const entries = readdirSync(installPath, { withFileTypes: true })
  const bats = entries
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.toLowerCase().endsWith('.bat') &&
        !/unins/i.test(entry.name)
    )
    .map((entry) => entry.name)

  return bats.find((name) => /launch/i.test(name)) ?? bats[0]
}

export interface BatchLauncher {
  executable: string
  args: string[]
}

// Parses the simple launchers Zoom ships for DOS/ScummVM games, e.g.
//   start .\\ScummVM\\scummvm.exe --zoom-splash=black -c "game.ini" gameid
export function parseBatchLauncher(content: string): BatchLauncher | undefined {
  const line = content
    .split(/\r?\n/)
    .find((l) => /\.exe/i.test(l) && !/^\s*(rem|::)/i.test(l))

  if (!line) return undefined

  const tokens = [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(
    (match) => match[1] ?? match[2]
  )

  const exeIndex = tokens.findIndex(
    (token) => token && token.toLowerCase().endsWith('.exe')
  )
  if (exeIndex === -1) return undefined

  const executable = tokens[exeIndex].replaceAll('\\', '/').replace(/^\.\//, '')
  const args = tokens.slice(exeIndex + 1).filter(Boolean)

  return { executable, args }
}
