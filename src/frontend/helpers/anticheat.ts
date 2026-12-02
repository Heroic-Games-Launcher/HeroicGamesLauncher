import type { AntiCheatInfo, Runner } from 'common/types'

// Epic's catalog app name for Fortnite, not the display title.
export const FORTNITE_APP_NAME = 'fortnite'

export const UNSAFE_ANTICHEAT_STATUSES = ['Denied', 'Broken', 'Unknown']

type Platform = NodeJS.Platform | 'unknown'

type AnticheatTarget = {
  appName?: string
  runner?: Runner
}

/**
 * Fortnite is the only title with a dedicated anticheat notice on Linux, where
 * Epic enabled Easy Anti-Cheat for it.
 */
export function isFortniteOnLinux(
  platform: Platform | undefined,
  { appName, runner }: AnticheatTarget
): boolean {
  return (
    platform === 'linux' &&
    runner === 'legendary' &&
    appName?.toLowerCase() === FORTNITE_APP_NAME
  )
}

/**
 * Whether installing this game has to go through the broken anticheat
 * confirmation first. Fortnite on Linux skips it: the notice is the
 * disclosure and installation is allowed without the settings toggle.
 */
export function needsAnticheatConfirmation(
  anticheatInfo: AntiCheatInfo | null,
  platform: Platform | undefined,
  target: AnticheatTarget
): boolean {
  if (isFortniteOnLinux(platform, target)) {
    return false
  }

  return (
    !!anticheatInfo && UNSAFE_ANTICHEAT_STATUSES.includes(anticheatInfo.status)
  )
}
