import { logInfo, logWarning, LogPrefix } from 'backend/logger'
import { isLinux, isMac, isWindows } from 'backend/constants/environment'
import { GlobalConfig } from 'backend/config'
import { isSteamRunning } from 'backend/shortcuts/nonesteamgame/steamProcess'
import type {
  AureliaworksChange,
  AureliaworksResult,
  AureliaworksSettings
} from 'common/types/steam'
import { runAureliaLocal } from './aurelia'
import type { AureliaAureliaworksResponse } from './aurelia_types'

const COMMAND = ['config', 'aureliaworks']

function toSettings(
  response: AureliaAureliaworksResponse
): AureliaworksSettings {
  return {
    mode: response.aureliaworks_mode,
    customPath: response.aureliaworks_path ?? undefined,
    installDir: response.effective_path ?? undefined,
    steamInstall: response.aureliaworks_steam_install,
    allowedGames: (response.aureliaworks_allowed_protected ?? []).map(String)
  }
}

/** Command line arguments for a change. */
export function aureliaworksArgs(change: AureliaworksChange): string[] {
  const args: string[] = []
  if (change.mode) args.push(change.mode)
  // Empty drops a custom folder
  if (change.path !== undefined) args.push(`--path=${change.path}`)
  if (change.steamInstall) args.push('--steam-install', change.steamInstall)
  if (change.allow) args.push('--allow', change.allow)
  if (change.disallow) args.push('--disallow', change.disallow)
  // Heroic's dialog already asked
  if (change.allow) args.push('--yes')
  return args
}

/** Undefined when Aurelia lacks aureliaworks. */
export async function getAureliaworksSettings(): Promise<
  AureliaworksSettings | undefined
> {
  if (isWindows) return undefined
  try {
    return toSettings(
      await runAureliaLocal<AureliaAureliaworksResponse>(COMMAND)
    )
  } catch (error) {
    // Older builds lack the command
    if (!String(error).includes('unrecognized subcommand')) {
      logWarning(
        ['Unable to read the aureliaworks settings', error],
        LogPrefix.Steam
      )
    }
    return undefined
  }
}

/** Would a launch use aureliaworks now? */
export async function aureliaworksActive(): Promise<boolean> {
  // Windows runs games natively, without Wine
  if (!isLinux && !isMac) return false
  const mode = (await getAureliaworksSettings())?.mode
  if (mode !== 'auto') return mode === 'on'
  const { defaultSteamPath } = GlobalConfig.get().getSettings()
  return !isSteamRunning(defaultSteamPath.replaceAll("'", ''))
}

/** Applies from the next launch. */
export async function setAureliaworksSettings(
  change: AureliaworksChange
): Promise<AureliaworksResult> {
  const args = aureliaworksArgs(change)
  try {
    const response = await runAureliaLocal<AureliaAureliaworksResponse>([
      ...COMMAND,
      ...args
    ])
    logInfo(['aureliaworks settings changed:', args.join(' ')], LogPrefix.Steam)
    return { settings: toSettings(response) }
  } catch (error) {
    logWarning(
      ['Unable to change the aureliaworks settings', error],
      LogPrefix.Steam
    )
    return { error: error instanceof Error ? error.message : String(error) }
  }
}
