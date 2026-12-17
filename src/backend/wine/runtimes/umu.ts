import { existsSync } from 'graceful-fs'
import { GameSettings } from 'common/types'
import { isLinux } from 'backend/constants/environment'
import { logInfo, logWarning, LogPrefix } from 'backend/logger'
import { isOnline } from 'backend/online_monitor'
import { getUmuPath, isUmuSupported } from 'backend/utils/compatibility_layers'
import { download } from './runtimes'

/**
 * Returns whether running this game depends on the UMU runtime.
 */
export async function gameUsesUmu(
  gameSettings: GameSettings,
  isNative: boolean
): Promise<boolean> {
  if (!isLinux) return false
  if (isNative) return Boolean(gameSettings.steamRuntime)
  return isUmuSupported(gameSettings, false)
}

/**
 * Ensures the UMU runtime is installed for a game that needs it. Called after
 * a successful install so the game can be launched offline right away.
 */
export async function ensureUmuRuntime(
  gameSettings: GameSettings,
  isNative: boolean
): Promise<boolean> {
  if (!(await gameUsesUmu(gameSettings, isNative))) return true

  const umuPath = await getUmuPath()
  if (existsSync(umuPath)) return true

  if (!isOnline()) {
    logInfo('Skipping UMU runtime download while offline.', LogPrefix.Runtime)
    return false
  }

  const downloaded = await download('umu')
  if (!downloaded) {
    logWarning(
      'UMU runtime is needed to run this game but could not be downloaded. It will not be available offline until it is installed.',
      LogPrefix.Runtime
    )
  }
  return downloaded
}
