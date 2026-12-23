import type { AureliaLaunchTarget } from './aurelia_types'

/** Keeps native "No Steam" without Steam. */
export function withoutDefaultSteam(
  target: AureliaLaunchTarget
): AureliaLaunchTarget {
  // Plain `play` starts Steam for Steamworks
  return target.steam_mode === 'none' && !target.flags.includes('--steam-mode')
    ? { ...target, flags: [...target.flags, '--steam-mode', 'none'] }
    : target
}

/**
 * Launch choices while aureliaworks is active.
 *
 * It replaces host Steam and standalone,
 * except for native macOS games.
 */
export function withStandIn(
  targets: AureliaLaunchTarget[]
): AureliaLaunchTarget[] {
  const platform = targets.find((target) => target.default)?.platform
  if (platform === 'macos') return targets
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
