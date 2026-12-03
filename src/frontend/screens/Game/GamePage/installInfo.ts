import { InstallInfo, Runner } from 'common/types'

type MissingInstallInfoAction = 'ignore' | 'install-info-unavailable' | 'error'

/**
 * What the game page should do when the install info lookup returned nothing.
 * Steam can fail that lookup while logged out and the page must stay usable;
 * GOG, Zoom and itch.io can legitimately have no install info (invalid cache,
 * feature off, or no installer files for the platform), so they get the inline
 * panel instead of the generic error screen.
 */
export function getMissingInstallInfoAction(
  runner: Runner
): MissingInstallInfoAction {
  if (runner === 'steam') {
    return 'ignore'
  }

  if (runner === 'gog' || runner === 'zoom' || runner === 'itchio') {
    return 'install-info-unavailable'
  }

  return 'error'
}

// A zero/zero manifest is the GOG goodie case: the store answered, but there
// is no downloadable content. Both the initial load and Try again must use it.
export function isGoodieInstallInfo(info: InstallInfo): boolean {
  return Boolean(
    info.manifest &&
    info.manifest.disk_size === 0 &&
    info.manifest.download_size === 0
  )
}

/**
 * Try again for the install info lookup. A successful result replaces the
 * inline unavailable state; a failure keeps it so the user can retry again.
 */
export async function retryInstallInfoLookup(
  load: () => Promise<InstallInfo | null>,
  onLoaded: (info: InstallInfo) => void
): Promise<InstallInfo | null> {
  const info = await load()

  if (!info) {
    return null
  }

  onLoaded(info)
  return info
}
