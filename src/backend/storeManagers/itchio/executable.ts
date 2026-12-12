import { chmodSync } from 'graceful-fs'

import { LogPrefix, logWarning } from 'backend/logger'

import type { ButlerdPlatformKey } from './launchCandidate'

// butlerd heals executable bits on download, but syncs, imports and older
// butler builds can still leave a native binary or script without them.
export function ensureExecutablePermission(
  executable: string | undefined,
  platformKey: ButlerdPlatformKey | undefined
): void {
  if (!executable) return
  if (platformKey !== 'linux' && platformKey !== 'osx') return
  if (platformKey === 'osx' && executable.endsWith('.app')) return
  try {
    chmodSync(executable, 0o755)
  } catch (err) {
    logWarning(
      `itch.io: could not make ${executable} executable: ${
        (err as Error).message
      }`,
      LogPrefix.Itchio
    )
  }
}
