import { existsSync } from 'graceful-fs'
import { join } from 'node:path'

export const linuxInstallerPath = (downloadRoot: string, filename: string) =>
  join(downloadRoot, filename)

export function resolveStartScript(gamePath: string): string | undefined {
  const candidate = join(gamePath, 'start.sh')

  return existsSync(candidate) ? candidate : undefined
}
