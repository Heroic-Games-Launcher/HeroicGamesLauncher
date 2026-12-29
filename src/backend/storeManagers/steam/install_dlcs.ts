import type { SteamInstallDlcInfo } from 'common/types/steam'
import type { AureliaDryRunResponse } from './aurelia_types'

// Owned DLCs the install can pick
export function dryRunDlcs(
  dryRun: Pick<AureliaDryRunResponse, 'dlcs'>
): SteamInstallDlcInfo[] {
  return (dryRun.dlcs ?? [])
    .filter((dlc) => dlc.owned !== false)
    .map((dlc) => ({
      app_name: String(dlc.app_id),
      title: dlc.name || String(dlc.app_id),
      download_size: dlc.download_size,
      disk_size: dlc.disk_size
    }))
}

// Install flags for a DLC choice
export function dlcSelectionArgs(
  installDlcs: string[] = [],
  skippedDlcs: string[] = []
): string[] {
  const skipped = new Set(skippedDlcs)
  if (!skipped.size) return []
  const kept = installDlcs.filter((id) => !skipped.has(id))
  return kept.length ? ['--dlcs', kept.join(',')] : ['--skip-dlcs']
}
