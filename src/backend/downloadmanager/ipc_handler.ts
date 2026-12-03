import { addHandler, addListener } from '../ipc'
import {
  addToQueue,
  cancelCurrentDownload,
  cancelQueuedDownload,
  getQueueInformation,
  pauseCurrentDownload,
  removeFromQueue,
  resumeCurrentDownload
} from './downloadqueue'
import { t } from 'i18next'
import { sendGameStatusUpdate } from 'backend/utils'
import { showDialogBoxModalAuto } from 'backend/dialog/dialog'

import type { DMQueueElement } from 'common/types'
import { libraryManagerMap } from 'backend/storeManagers'

addHandler('install', async (_e, args) => {
  if (
    args?.previousProgress?.folder &&
    args.previousProgress.folder !== args.path
  ) {
    if (args.previousProgressStrategy === 'move') {
      sendGameStatusUpdate({
        appName: args.gameInfo.app_name,
        status: 'moving'
      })

      const result = await libraryManagerMap[args.runner].movePartialDownload(
        args.previousProgress.folder,
        args.path,
        args.gameInfo
      )

      if (result.status === 'error') {
        showDialogBoxModalAuto({
          title: t(
            'box.error.previous_progress_move_failure.title',
            'Failed to move previously downloaded files'
          ),
          message: t(
            'box.error.previous_progress_move_failure.message',
            `Error: {{error}}\nContinuing without moving previous progress.`,
            { error: result.error }
          ),
          type: 'ERROR'
        })
      }
    } else if (args.previousProgressStrategy === 'delete') {
      const result = await libraryManagerMap[args.runner].deletePartialDownload(
        args.previousProgress.folder,
        args.gameInfo
      )

      if (result.status === 'error') {
        showDialogBoxModalAuto({
          title: t(
            'box.error.previous_progress_delete_failure.title',
            'Failed to delete previously downloaded files'
          ),
          message: t(
            'box.error.previous_progress_delete_failure.message',
            `Error: {{error}}\nContinuing without deleting previous progress.`,
            { error: result.error }
          ),
          type: 'ERROR'
        })
      }
    }
  }

  const dmQueueElement: DMQueueElement = {
    params: args,
    type: 'install',
    addToQueueTime: Date.now(),
    endTime: 0,
    startTime: 0
  }

  await addToQueue(dmQueueElement, { userStarted: true })

  // Add Dlcs to the queue
  if (
    Array.isArray(args.installDlcs) &&
    args.installDlcs.length > 0 &&
    args.runner === 'legendary'
  ) {
    for (const dlc of args.installDlcs) {
      const dlcQueueElement: DMQueueElement = {
        params: {
          ...args,
          appName: dlc
        },
        type: 'install',
        addToQueueTime: Date.now(),
        endTime: 0,
        startTime: 0
      }
      await addToQueue(dlcQueueElement)
    }
  }
})

addHandler('updateGame', async (_e, args) => {
  const {
    gameInfo: {
      install: { platform, install_path }
    }
  } = args

  const dmQueueElement: DMQueueElement = {
    params: { ...args, path: install_path!, platformToInstall: platform! },
    type: 'update',
    addToQueueTime: Date.now(),
    endTime: 0,
    startTime: 0
  }

  await addToQueue(dmQueueElement, { userStarted: true })
})

addListener('removeFromDMQueue', (e, appName) => removeFromQueue(appName))
addListener('resumeCurrentDownload', () => void resumeCurrentDownload())
addListener('pauseCurrentDownload', () => pauseCurrentDownload())
addListener('cancelDownload', (e, removeDownloaded) =>
  cancelCurrentDownload({ removeDownloaded })
)
addListener('cancelQueuedDownload', (e, appName, removeDownloaded) =>
  cancelQueuedDownload(appName, removeDownloaded)
)
addHandler('getDMQueueInformation', getQueueInformation)

addHandler('getRunnerPartialDownloadCapabilities', (_e, runner) => {
  return libraryManagerMap[runner].getPartialDownloadCapabilities()
})
