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
