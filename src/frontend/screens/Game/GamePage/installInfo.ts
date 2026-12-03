import { InstallInfo, Runner } from 'common/types'

type MissingInstallInfoAction =
  | 'ignore'
  | 'install-info-unavailable'
  | 'not-installable'
  | 'error'

/**
 * What the game page should do when the install info lookup returned nothing.
 * Steam can fail that lookup while logged out and the page must stay usable;
 * GOG can legitimately have no install info (invalid cache), so it gets the
 * inline panel. Zoom still uses the not-installable state for now.
 */
export function getMissingInstallInfoAction(
  runner: Runner
): MissingInstallInfoAction {
  if (runner === 'steam') {
    return 'ignore'
  }

  if (runner === 'gog') {
    return 'install-info-unavailable'
  }

  if (runner === 'zoom') {
    return 'not-installable'
  }

  return 'error'
}

/**
 * Try again for the install info lookup. A successful result replaces the
 * inline unavailable state; a failure keeps it so the user can retry again.
 */
export async function retryInstallInfoLookup(
  load: () => Promise<InstallInfo | null>,
  onLoaded: (info: InstallInfo) => void,
  onUnavailableChange: (unavailable: boolean) => void
): Promise<InstallInfo | null> {
  const info = await load()

  if (!info) {
    return null
  }

  onLoaded(info)
  onUnavailableChange(false)
  return info
}
