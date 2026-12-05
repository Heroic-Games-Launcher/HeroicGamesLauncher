export type InstallTab = 'installation' | 'components' | 'dlcs' | 'wine'

export type DlcMasterState = 'all' | 'partial' | 'none'

export function getVisibleInstallTabs({
  hasComponents,
  hasDlcs,
  hasWine
}: {
  hasComponents: boolean
  hasDlcs: boolean
  hasWine: boolean
}): InstallTab[] {
  return [
    'installation',
    ...(hasComponents ? (['components'] as const) : []),
    ...(hasDlcs ? (['dlcs'] as const) : []),
    ...(hasWine ? (['wine'] as const) : [])
  ]
}

export function getDlcMasterState(
  selected: string[],
  all: string[]
): DlcMasterState {
  const selectedCount = all.filter((id) => selected.includes(id)).length

  if (selectedCount === 0) {
    return 'none'
  }

  return selectedCount === all.length ? 'all' : 'partial'
}

export function toggleAllDlcs(state: DlcMasterState, all: string[]): string[] {
  return state === 'all' ? [] : [...all]
}

export interface InstallSize {
  download_size: number
  disk_size: number
}

// Base plus picked DLC sizes
export function selectedInstallSize(
  base: InstallSize,
  dlcs: Array<{ app_name: string } & Partial<InstallSize>>,
  selected: string[]
): InstallSize {
  return dlcs
    .filter((dlc) => selected.includes(dlc.app_name))
    .reduce(
      (total, dlc) => ({
        download_size: total.download_size + (dlc.download_size ?? 0),
        disk_size: total.disk_size + (dlc.disk_size ?? 0)
      }),
      { ...base }
    )
}
