import { addHandler, addListener } from 'backend/ipc'
import { SteamUser } from './user'
import { libraryManagerMap } from '..'
import {
  getSteamDownloadLimit,
  runAurelia,
  setSteamDownloadLimit
} from './aurelia'
import { describeError } from './utils'
import {
  browseWorkshop,
  getWorkshopChanges,
  getWorkshopUserFiles,
  getWorkshopFavorites,
  getWorkshopComments,
  getWorkshopDetails,
  getWorkshopItemPage,
  getWorkshopStatus,
  postWorkshopComment,
  runWorkshopAction,
  setWorkshopFavorite,
  voteWorkshopItem
} from './workshop'
import {
  getSteamLinuxRuntimeSettings,
  setSteamLinuxRuntimeSetting,
  getSteamLinuxRuntime,
  setSteamLinuxRuntime
} from './linux_runtime'
import { logError, LogPrefix } from 'backend/logger'

addHandler('getSteamUsers', () => SteamUser.getAccounts())

addHandler('getSteamDlcInfo', async (_e, appName, noCache) =>
  libraryManagerMap['steam'].getDLCInfo(appName, noCache)
)

addHandler('getSteamInstallLibraries', async () =>
  libraryManagerMap['steam'].getInstallLibraries()
)

addHandler('getSteamDownloadLimit', async () => getSteamDownloadLimit())

addHandler('setSteamDownloadLimit', async (_e, kbit) =>
  setSteamDownloadLimit(kbit)
)

addHandler('getSteamCloudSyncStatus', (_e, appName) =>
  libraryManagerMap['steam'].getGame(appName).getCloudSyncStatus()
)

addHandler('runSteamCloudSync', async (_e, appName, direction) =>
  libraryManagerMap['steam'].getGame(appName).runCloudSync(direction)
)

addHandler('resolveSteamCloudSync', async (_e, appName, resolve) =>
  libraryManagerMap['steam'].getGame(appName).resolveCloudSync(resolve)
)

addHandler('listSteamCloudFiles', async (_e, appName) =>
  libraryManagerMap['steam'].getGame(appName).listCloudFiles()
)

addHandler('setSteamDlcEnabled', async (_e, dlcAppId, enabled) =>
  // setDlcEnabled operates on the DLC's app id, not a specific game instance.
  libraryManagerMap['steam'].getGame(dlcAppId).setDlcEnabled(dlcAppId, enabled)
)

addHandler('getSteamLinuxRuntimeSettings', async () =>
  getSteamLinuxRuntimeSettings()
)

addHandler('setSteamLinuxRuntimeSetting', async (_e, key, value) =>
  setSteamLinuxRuntimeSetting(key, value)
)

addHandler('getSteamLinuxRuntime', async (_e, appName) =>
  getSteamLinuxRuntime(appName)
)

addHandler('setSteamLinuxRuntime', async (_e, appName, choice) =>
  setSteamLinuxRuntime(appName, choice)
)

addHandler('getSteamLaunchTargets', async (_e, appName) =>
  libraryManagerMap['steam'].getGame(appName).getLaunchTargets()
)

addHandler('setSteamLaunchTarget', (_e, appName, targetId) =>
  libraryManagerMap['steam'].getGame(appName).setLaunchTarget(targetId)
)

// Opens the Windows Steam installer under Wine
addHandler('installSteamWineRuntime', async () => {
  try {
    await runAurelia(['steam-runtime', 'install'])
    return { status: 'done' as const }
  } catch (error) {
    logError(
      ['Failed to install the in-Wine Steam runtime', describeError(error)],
      LogPrefix.Steam
    )
    return { status: 'error' as const, error: describeError(error) }
  }
})

addHandler('browseSteamWorkshop', async (_e, appId, options) =>
  browseWorkshop(appId, options)
)

addHandler('getSteamWorkshopStatus', async (_e, appId) =>
  getWorkshopStatus(appId)
)

addHandler('getSteamWorkshopDetails', async (_e, ids) =>
  getWorkshopDetails(ids)
)

addHandler('runSteamWorkshopAction', async (_e, appId, itemId, action) =>
  runWorkshopAction(appId, itemId, action)
)

addHandler('getSteamWorkshopItemPage', async (_e, id) =>
  getWorkshopItemPage(id)
)

addHandler('getSteamWorkshopChanges', async (_e, id, start, count) =>
  getWorkshopChanges(id, start, count)
)

addHandler(
  'getSteamWorkshopUserFiles',
  async (_e, profile, appId, page, count) =>
    getWorkshopUserFiles(profile, appId, page, count)
)

addHandler('getSteamWorkshopFavorites', async (_e, appId) =>
  getWorkshopFavorites(appId)
)

addHandler('getSteamWorkshopComments', async (_e, id, start, count) =>
  getWorkshopComments(id, start, count)
)

addHandler('postSteamWorkshopComment', async (_e, id, text) =>
  postWorkshopComment(id, text)
)

addHandler('voteSteamWorkshopItem', async (_e, id, up) =>
  voteWorkshopItem(id, up)
)

addHandler('setSteamWorkshopFavorite', async (_e, id, favorite) =>
  setWorkshopFavorite(id, favorite)
)

addListener('logoutSteamAccount', (_e, steamId) => {
  void SteamUser.logoutAccount(steamId)
})
