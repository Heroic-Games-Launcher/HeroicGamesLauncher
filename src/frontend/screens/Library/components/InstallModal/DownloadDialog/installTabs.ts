export type InstallTab = 'installation' | 'components' | 'dlcs' | 'wine'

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
