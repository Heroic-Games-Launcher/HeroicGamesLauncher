import SideloadLibraryManager from 'backend/storeManagers/sideload/library'
import GOGLibraryManager from 'backend/storeManagers/gog/library'
import LegendaryLibraryManager from 'backend/storeManagers/legendary/library'
import NileLibraryManager from 'backend/storeManagers/nile/library'
import ZoomLibraryManager from 'backend/storeManagers/zoom/library'
import ItchioLibraryManager from 'backend/storeManagers/itchio/library'
import SteamLibraryManager from 'backend/storeManagers/steam/library'
import HumbleBundleLibraryManager from 'backend/storeManagers/humble_bundle/library'

import { logInfo, RunnerToLogPrefixMap } from 'backend/logger'
import {
  addToQueue,
  hasFailedUpdate
} from 'backend/downloadmanager/downloadqueue'

import type { DMQueueElement, GameInfo, Runner } from 'common/types'
import type { LibraryManager } from 'common/types/game_manager'

export const libraryManagerMap = {
  sideload: new SideloadLibraryManager(),
  gog: new GOGLibraryManager(),
  legendary: new LegendaryLibraryManager(),
  nile: new NileLibraryManager(),
  zoom: new ZoomLibraryManager(),
  itchio: new ItchioLibraryManager(),
  steam: new SteamLibraryManager(),
  'humble-bundle': new HumbleBundleLibraryManager()
} satisfies Record<Runner, LibraryManager>

function getDMElement(gameInfo: GameInfo, appName: string) {
  const {
    install: { install_path, platform },
    runner
  } = gameInfo
  const dmQueueElement: DMQueueElement = {
    params: {
      appName,
      gameInfo,
      runner,
      path: install_path!,
      platformToInstall: platform!
    },
    type: 'update',
    addToQueueTime: Date.now(),
    endTime: 0,
    startTime: 0
  }
  return dmQueueElement
}

export function autoUpdate(runner: Runner, gamesToUpdate: string[]) {
  const logPrefix = RunnerToLogPrefixMap[runner]
  gamesToUpdate.forEach(async (appName) => {
    const game = libraryManagerMap[runner].getGame(appName)
    const { ignoreGameUpdates } = await game.getSettings()
    const gameInfo = game.getGameInfo()
    const gameIsAvailable = await game.isGameAvailable()
    if (hasFailedUpdate(appName, runner)) {
      // Stops the update retry loop.
      logInfo(
        `Skipping auto-update for ${gameInfo.title}: its last update failed`,
        logPrefix
      )
    } else if (!ignoreGameUpdates && gameIsAvailable) {
      logInfo(`Auto-Updating ${gameInfo.title}`, logPrefix)
      const dmQueueElement: DMQueueElement = getDMElement(gameInfo, appName)
      addToQueue(dmQueueElement)
      // remove from the array to avoid downloading the same game twice
      gamesToUpdate = gamesToUpdate.filter((game) => game !== appName)
    } else {
      logInfo(`Skipping auto-update for ${gameInfo.title}`, logPrefix)
    }
  })
  return gamesToUpdate
}

export async function initStoreManagers() {
  return Promise.all(
    Object.values(libraryManagerMap).map((manager) => manager.init())
  )
}
