import type { AureliaLaunchTarget } from './aurelia_types'

/** One native row; Heroic adds host. */
export function mergeLinuxHostRow(
  targets: AureliaLaunchTarget[]
): AureliaLaunchTarget[] {
  const host = targets.find((target) => target.id === 'linux-host')
  if (!host || !targets.some((target) => target.id === 'linux')) return targets
  return targets
    .filter((target) => target !== host)
    .map((target) =>
      target.id === 'linux'
        ? { ...target, default: target.default || host.default }
        : target
    )
}

/**
 * Launch choices while aureliaworks is active.
 *
 * It replaces host Steam and standalone.
 */
export function withStandIn(
  targets: AureliaLaunchTarget[]
): AureliaLaunchTarget[] {
  const platform = targets.find((target) => target.default)?.platform
  const result = targets
    .filter((target) => target.steam_mode !== 'host')
    .map(
      (target): AureliaLaunchTarget => ({
        ...target,
        steam_mode:
          target.steam_mode === 'none' ? 'aureliaworks' : target.steam_mode,
        default: false
      })
    )
  const usable = result.filter(
    (target) => target.steam_mode === 'aureliaworks' && target.available
  )
  const pick =
    usable.find((target) => target.platform === platform) ??
    usable[0] ??
    result.find((target) => target.available)
  if (pick) pick.default = true
  return result
}

/** Stored host picks use aureliaworks. */
export function standInSelection(
  selected: string | undefined,
  targets: AureliaLaunchTarget[]
): string | undefined {
  if (!targets.some((target) => target.steam_mode === 'aureliaworks')) {
    return selected
  }
  if (selected === 'windows-host') return 'windows-standalone'
  if (selected === 'linux-host') return 'linux'
  return selected
}
