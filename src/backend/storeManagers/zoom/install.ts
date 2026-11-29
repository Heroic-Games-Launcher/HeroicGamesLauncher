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
