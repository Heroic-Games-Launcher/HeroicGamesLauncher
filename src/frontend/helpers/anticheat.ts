import type { AntiCheatInfo, Runner } from 'common/types'

// Epic's catalog app name for Fortnite, not the display title.
const FORTNITE_APP_NAME = 'fortnite'

const UNSAFE_ANTICHEAT_STATUSES = ['Denied', 'Broken', 'Unknown']

type AnticheatConfirmation = 'fortnite' | 'generic' | null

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
 * Which confirmation, if any, installing this game needs first.
 *
 * Fortnite on Linux always gets its own confirmation: the anticheat notice is
 * the disclosure and the generic broken-anticheat flow, with the Advanced
 * toggle, does not apply to it. `alreadyConfirmed` is set when the user
 * accepted that confirmation, so the install goes through.
 */
export function anticheatConfirmationFor(
  anticheatInfo: AntiCheatInfo | null,
  platform: Platform | undefined,
  target: AnticheatTarget,
  alreadyConfirmed = false
): AnticheatConfirmation {
  if (alreadyConfirmed) {
    return null
  }

  if (isFortniteOnLinux(platform, target)) {
    return 'fortnite'
  }

  const isUnsafe =
    !!anticheatInfo && UNSAFE_ANTICHEAT_STATUSES.includes(anticheatInfo.status)

  return isUnsafe ? 'generic' : null
}

/**
 * Runs the confirmation that matches the current game. Returns true when a
 * confirmation was opened, so the install waits for the user.
 */
export function runAnticheatConfirmation(
  confirmation: AnticheatConfirmation,
  handlers: {
    fortnite: () => void
    generic: () => void
  }
): boolean {
  if (confirmation === 'fortnite') {
    handlers.fortnite()
    return true
  }

  if (confirmation === 'generic') {
    handlers.generic()
    return true
  }

  return false
}
