import type { AntiCheatInfo, Runner } from 'common/types'

const FORTNITE_APP_NAME = 'fortnite'
const UNSAFE_STATUSES = ['Denied', 'Broken', 'Unknown']

type Target = {
  appName?: string
  runner?: Runner
}

export function isFortniteOnLinux(
  platform: NodeJS.Platform | 'unknown' | undefined,
  { appName, runner }: Target
) {
  return (
    platform === 'linux' &&
    runner === 'legendary' &&
    appName?.toLowerCase() === FORTNITE_APP_NAME
  )
}

export function anticheatConfirmationFor(
  anticheatInfo: AntiCheatInfo | null,
  platform: NodeJS.Platform | 'unknown' | undefined,
  target: Target,
  alreadyConfirmed = false
): 'fortnite' | 'generic' | null {
  if (alreadyConfirmed) {
    return null
  }

  if (isFortniteOnLinux(platform, target)) {
    return 'fortnite'
  }

  const isUnsafe =
    !!anticheatInfo && UNSAFE_STATUSES.includes(anticheatInfo.status)

  return isUnsafe ? 'generic' : null
}
