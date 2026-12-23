import { libraryManagerMap } from 'backend/storeManagers'
import { TypeCheckedStoreBackend } from './../electron_store'
import { logError, logInfo, LogPrefix, logWarning } from 'backend/logger'
import { removeFolder, sendGameStatusUpdate } from '../utils'
import { DMQueueElement, DMStatus, DownloadManagerState } from 'common/types'
import { installQueueElement, updateQueueElement } from './utils'
import { sendFrontendMessage } from '../ipc'
import { callAbortController } from 'backend/utils/aborthandler/aborthandler'
import { notify } from '../dialog/dialog'
import i18next from 'i18next'
import { runnerCapabilities } from 'common/runnerCapabilities'
import { createRedistDMQueueElement } from 'backend/storeManagers/gog/redist'
import {
  forgetSteamInstall,
  pruneSteamBacklog
} from 'backend/storeManagers/steam/backlog'
import { existsSync } from 'fs'
import { gogRedistPath } from 'backend/storeManagers/gog/constants'
import { onConnectivityChange } from 'backend/online_monitor'

const downloadManager = new TypeCheckedStoreBackend('downloadManager', {
  cwd: 'store',
  name: 'download-manager'
})

/*
#### Private ####
*/

let queueState: DownloadManagerState = 'idle'
let currentElement: DMQueueElement | null = null
let autoPaused = false
// E2E tests seed the queue without a download to run.
let queueHeld = false
// Running loop stops overlapping runs.
let queueLoop: Promise<void> | null = null
// Failed updates; auto-update skips them.
const failedUpdates = new Set<string>()
const updateKey = (appName: string, runner: string) => `${runner}:${appName}`

interface ExternalDownload {
  // Settles with the download's outcome.
  finish: (status: DMStatus) => void
  done: Promise<DMStatus>
  // Settles once the queue recorded it.
  recorded: () => void
  whenRecorded: Promise<void>
  // Queue loop awaits `done`.
  claimed: boolean
  // User cancelled; skip the history.
  cancelled: boolean
}
// Downloads a backend runs itself; the queue only shows them.
const externalDownloads = new Map<string, ExternalDownload>()

onConnectivityChange((status) => {
  if (status === 'offline' && isRunning()) {
    logInfo('System offline, auto-pausing downloads', LogPrefix.DownloadManager)
    pauseCurrentDownload()
    autoPaused = true
  } else if (status === 'online' && autoPaused) {
    logInfo('System online, auto-resuming downloads', LogPrefix.DownloadManager)
    autoPaused = false
    void resumeCurrentDownload()
  }
})

function getFirstQueueElement() {
  const elements = downloadManager.get('queue', [])
  return elements.at(0) ?? null
}

function isPaused(): boolean {
  return queueState === 'paused'
}

function isIdle(): boolean {
  return queueState === 'idle' || !currentElement
}

function isRunning(): boolean {
  return queueState === 'running'
}

function addToFinished(element: DMQueueElement, status: DMStatus) {
  const elements = downloadManager.get('finished', [])

  const elementIndex = elements.findIndex(
    (el) => el.params.appName === element.params.appName
  )

  if (elementIndex >= 0) {
    elements[elementIndex] = { ...element, status: status ?? 'abort' }
  } else {
    elements.push({ ...element, status })
  }

  downloadManager.set('finished', elements)
  logInfo(
    [element.params.appName, 'added to download manager finished.'],
    LogPrefix.DownloadManager
  )
}

/*
#### Public ####
*/

/**
 * Show a download a backend runs itself (e.g. a game version fetched while
 * starting the game) as a queue element, with the progress it reports through
 * `sendProgressUpdate`. Returns the function to call with the outcome; it
 * resolves once the element moved to the finished downloads.
 *
 * Returns undefined, tracking nothing, while the game already has a queued
 * download (its own or a tracked one): that one keeps its place.
 *
 * A paused element stays queued and resumes as a normal install.
 */
function trackExternalDownload(
  element: DMQueueElement
): ((status: DMStatus) => Promise<void>) | undefined {
  const { appName, runner } = element.params
  const key = updateKey(appName, runner)

  const elements = downloadManager.get('queue', [])
  if (
    externalDownloads.has(key) ||
    elements.some(
      (el) => updateKey(el.params.appName, el.params.runner) === key
    )
  ) {
    logWarning(
      [appName, 'already has a queued download, not tracking another'],
      LogPrefix.DownloadManager
    )
    return undefined
  }

  let finish: ExternalDownload['finish'] = () => undefined
  const done = new Promise<DMStatus>((resolve) => {
    finish = resolve
  })
  let recorded: ExternalDownload['recorded'] = () => undefined
  const whenRecorded = new Promise<void>((resolve) => {
    recorded = resolve
  })
  const entry: ExternalDownload = {
    finish,
    done,
    recorded,
    whenRecorded,
    claimed: false,
    cancelled: false
  }
  externalDownloads.set(key, entry)

  elements.push(element)
  downloadManager.set('queue', elements)
  sendFrontendMessage('changedDMQueueInformation', elements, queueState)
  if (isIdle() && !isPaused()) {
    void initQueue()
  }

  let settled = false
  return async (status: DMStatus) => {
    if (settled) return
    settled = true
    if (externalDownloads.get(key) === entry) externalDownloads.delete(key)

    if (entry.claimed) {
      // The queue loop records it.
      entry.finish(status)
      await entry.whenRecorded
      return
    }
    // Cancelled before reaching the front.
    if (entry.cancelled) return
    // Never reached the front of the queue.
    addToFinished({ ...element, endTime: Date.now() }, status)
    removeFromQueue(appName)
  }
}

function initQueue(): Promise<void> {
  queueLoop ??= runQueue().finally(() => {
    queueLoop = null
  })
  return queueLoop
}

/** Keep seeded queue elements from starting, for e2e tests. */
function holdQueueForTests(hold: boolean) {
  queueHeld = hold
}

async function runQueue() {
  if (queueHeld) return

  // Drop Steam backlog entries we cancelled.
  const queuedSteam = new Set(
    downloadManager
      .get('queue', [])
      .filter((e) => e.params.runner === 'steam')
      .map((e) => e.params.appName)
  )
  await pruneSteamBacklog(queuedSteam)

  let element = getFirstQueueElement()

  while (element) {
    const queuedElements = downloadManager.get('queue', [])
    element.startTime = Date.now()
    // Resumes now; no longer paused.
    delete element.pausedAt
    queuedElements[0] = element
    downloadManager.set('queue', queuedElements)

    currentElement = element

    queueState = 'running'
    sendFrontendMessage('changedDMQueueInformation', queuedElements, queueState)

    const external = externalDownloads.get(
      updateKey(element.params.appName, element.params.runner)
    )
    if (external) external.claimed = true
    const { status } = external
      ? { status: await external.done }
      : element.type === 'install'
        ? await installQueueElement(element.params)
        : await updateQueueElement(element.params)
    element.endTime = Date.now()

    if (element.type === 'update') {
      const key = updateKey(element.params.appName, element.params.runner)
      if (status === 'error') failedUpdates.add(key)
      else if (status === 'done') failedUpdates.delete(key)
    }

    processNotification(element, status)

    if (!isPaused()) {
      addToFinished(element, status)
      removeFromQueue(element.params.appName)
      external?.recorded()
      // A finished element must not be cancellable anymore.
      currentElement = null
      element = getFirstQueueElement()
    } else {
      external?.recorded()
      element = null
    }
  }

  if (queueState !== 'paused') {
    queueState = 'idle'
  }
}

/** Whether this session's update failed. */
function hasFailedUpdate(appName: string, runner: string): boolean {
  return failedUpdates.has(updateKey(appName, runner))
}

/**
 * Queue a download. `userStarted` lets it
 * jump ahead of a paused download.
 */
async function addToQueue(
  element: DMQueueElement,
  { userStarted = false }: { userStarted?: boolean } = {}
) {
  if (!element) {
    logError(
      'Can not add undefined element to queue!',
      LogPrefix.DownloadManager
    )
    return
  }

  // Stores without an update flow never get update items in the queue, no
  // matter who asked: game page, menu, bulk action or auto-update.
  if (
    element.type === 'update' &&
    !runnerCapabilities[element.params.runner].update
  ) {
    logWarning(
      `Skipping update for ${element.params.appName}: ${element.params.runner} has no update flow`,
      LogPrefix.DownloadManager
    )
    return
  }

  sendGameStatusUpdate({
    appName: element.params.appName,
    runner: element.params.runner,
    folder: element.params.path,
    status: 'queued'
  })

  if (userStarted) {
    // Manual retry clears the failure.
    failedUpdates.delete(
      updateKey(element.params.appName, element.params.runner)
    )
  }

  // Let a pausing run wind down.
  if (isPaused()) await queueLoop

  const sameElement = (el: DMQueueElement) =>
    el.params.appName === element.params.appName &&
    el.params.runner === element.params.runner
  const added: DMQueueElement[] = []
  let redistElement: DMQueueElement | undefined

  if (!downloadManager.get('queue', []).some(sameElement)) {
    const gameInfo = libraryManagerMap[element.params.runner].getGameInfo(
      element.params.appName
    )
    if (!gameInfo?.isEAManaged && !gameInfo?.isUbisoftManaged) {
      const installInfo = await libraryManagerMap[
        element.params.runner
      ].getInstallInfo(
        element.params.appName,
        element.params.platformToInstall,
        {
          branch: element.params.branch,
          build: element.params.build
        }
      )

      let size = installInfo?.manifest?.download_size
      if (
        installInfo?.manifest &&
        'tag_download_size' in installInfo.manifest &&
        installInfo.manifest.tag_download_size?.length &&
        element.params.sdlList?.length
      ) {
        let taggedSize = 0
        for (const tag of element.params.sdlList) {
          taggedSize +=
            installInfo.manifest.tag_download_size.find(
              (tds) => tds.tag === tag
            )?.size ?? 0
        }
        if (taggedSize) {
          size = taggedSize
        }
      }

      element.params.sizeBytes = size

      if (
        element.params.runner === 'gog' &&
        element.params.platformToInstall.toLowerCase() === 'windows' &&
        installInfo &&
        installInfo.manifest &&
        'dependencies' in installInfo.manifest
      ) {
        const newDependencies = installInfo.manifest.dependencies || []
        if (newDependencies?.length || !existsSync(gogRedistPath)) {
          // create redist element
          redistElement = createRedistDMQueueElement()
          redistElement.params.dependencies = newDependencies
        }
      }
    } else {
      element.params.sizeBytes = undefined
    }
  }

  // No awaits below: concurrent adds stay ordered.
  const elements = dedupeQueue(downloadManager.get('queue', []))
  const elementIndex = elements.findIndex(sameElement)
  // Paused head yields to user downloads.
  const displacePaused =
    elementIndex < 0 && userStarted && isPaused() && elements.length > 0

  if (elementIndex >= 0) {
    elements[elementIndex] = element
  } else {
    // The redistributables are shared: queue them only once.
    if (
      redistElement &&
      !elements.some((el) => el.params.appName === 'gog-redist')
    ) {
      added.push(redistElement)
    }
    added.push(element)
    if (displacePaused) {
      elements[0] = { ...elements[0], pausedAt: Date.now() }
      elements.unshift(...added)
    } else {
      elements.push(...added)
    }
  }

  if (displacePaused) {
    // Paused game now waits in queue.
    const paused = elements[added.length]
    sendGameStatusUpdate({
      appName: paused.params.appName,
      runner: paused.params.runner,
      folder: paused.params.path,
      status: 'queued'
    })
    currentElement = null
    queueState = 'idle'
    logInfo(
      [paused.params.appName, 'paused; queued behind', element.params.appName],
      LogPrefix.DownloadManager
    )
  }

  downloadManager.set('queue', elements)
  logInfo(
    [element.params.gameInfo.title, ' was added to the download queue.'],
    LogPrefix.DownloadManager
  )

  sendFrontendMessage('changedDMQueueInformation', elements, queueState)

  if (isIdle()) {
    void initQueue()
  }
}

function removeFromQueue(appName: string) {
  if (appName && downloadManager.has('queue')) {
    const elements = downloadManager.get('queue', [])
    const index = elements.findIndex(
      (queueElement) => queueElement?.params.appName === appName
    )
    const runner = elements[index]?.params.runner
    if (index !== -1) {
      elements.splice(index, 1)
      downloadManager.delete('queue')
      downloadManager.set('queue', elements)
    }

    sendGameStatusUpdate({
      appName,
      runner,
      status: 'done'
    })

    logInfo(
      [appName, 'removed from download manager.'],
      LogPrefix.DownloadManager
    )

    sendFrontendMessage('changedDMQueueInformation', elements, queueState)
  }
}

function getQueueInformation() {
  const stored = downloadManager.get('queue', [])
  const elements = dedupeQueue(stored)
  const finished = downloadManager.get('finished', [])

  if (elements.length !== stored.length) {
    downloadManager.set('queue', elements)
    sendFrontendMessage('changedDMQueueInformation', elements, queueState)
  }

  return { elements, finished, state: queueState }
}

/** Queue entries are unique per game: drop leftovers from older versions. */
function dedupeQueue(elements: DMQueueElement[]) {
  const seen = new Set<string>()

  return elements.filter((el) => {
    const key = updateKey(el.params.appName, el.params.runner)
    if (seen.has(key)) {
      logWarning(
        [
          el.params.appName,
          'was duplicated in the download queue, dropping the extra entry.'
        ],
        LogPrefix.DownloadManager
      )
      return false
    }
    seen.add(key)
    return true
  })
}

/**
 * Move a queued download next to another one. The queue head is the download
 * in progress (or the paused one owning it) and never moves.
 */
function moveQueueItem(
  appName: string,
  targetAppName: string,
  place: 'before' | 'after'
) {
  const elements = dedupeQueue(downloadManager.get('queue', []))
  const from = elements.findIndex((el) => el.params.appName === appName)
  const target = elements.findIndex((el) => el.params.appName === targetAppName)

  if (from <= 0 || target < 1 || from === target) return

  const [element] = elements.splice(from, 1)
  // Locate the target again: removing the source may have shifted it.
  const targetIndex = elements.findIndex(
    (el) => el.params.appName === targetAppName
  )
  elements.splice(place === 'after' ? targetIndex + 1 : targetIndex, 0, element)

  downloadManager.set('queue', elements)
  sendFrontendMessage('changedDMQueueInformation', elements, queueState)
  logInfo(
    [appName, 'moved', place, targetAppName, 'in the download queue.'],
    LogPrefix.DownloadManager
  )
}

/** Drop an element and its partial files. */
function cancelElement(element: DMQueueElement, removeDownloaded: boolean) {
  if (Array.isArray(element.params.installDlcs)) {
    for (const dlc of element.params.installDlcs) {
      removeFromQueue(dlc)
    }
  }
  removeFromQueue(element.params.appName)

  const { appName, runner } = element.params
  const external = externalDownloads.get(updateKey(appName, runner))
  if (external) {
    external.cancelled = true
    // Queue loop stops the current one.
    if (!external.claimed) callAbortController(appName)
  }
  if (runner === 'steam') {
    // Aurelia knows the safe folder.
    void forgetSteamInstall(appName, removeDownloaded)
  } else if (removeDownloaded) {
    const { folder_name } = libraryManagerMap[runner]
      .getGame(appName)
      .getGameInfo()
    if (folder_name) {
      removeFolder(element.params.path, folder_name)
    }
  }
}

function cancelCurrentDownload({ removeDownloaded = false }) {
  if (currentElement) {
    if (isRunning()) {
      stopCurrentDownload()
    }
    cancelElement(currentElement, removeDownloaded)
    currentElement = null
  }
}

/** Cancel a paused game waiting in queue. */
function cancelQueuedDownload(appName: string, removeDownloaded = false) {
  if (currentElement?.params.appName === appName) {
    cancelCurrentDownload({ removeDownloaded })
    return
  }
  const element = downloadManager
    .get('queue', [])
    .find((el) => el.params.appName === appName)
  if (element) {
    cancelElement(element, removeDownloaded)
  }
}

function pauseCurrentDownload() {
  // Set first: runners check isPaused().
  queueState = 'paused'
  if (currentElement) {
    sendGameStatusUpdate({
      appName: currentElement.params.appName,
      runner: currentElement.params.runner,
      folder: currentElement.params.path,
      status: currentElement.type === 'install' ? 'installing' : 'updating',
      context: 'paused'
    })
    stopCurrentDownload()
  }
  autoPaused = false
  sendFrontendMessage(
    'changedDMQueueInformation',
    downloadManager.get('queue', []),
    queueState
  )
}

async function resumeCurrentDownload() {
  autoPaused = false
  // Let a pausing run wind down.
  await queueLoop
  void initQueue()
}

function stopCurrentDownload() {
  const { appName, runner } = currentElement!.params
  callAbortController(appName)
  libraryManagerMap[runner].getGame(appName).stop(false)
}

// notify the user based on the status of the element and the status of the queue
function processNotification(element: DMQueueElement, status: DMStatus) {
  const action = element.type === 'install' ? 'Installation' : 'Update'
  if (
    element.params.runner === 'gog' &&
    element.params.appName === 'gog-redist'
  ) {
    return
  }
  const { title } = libraryManagerMap[element.params.runner]
    .getGame(element.params.appName)
    .getGameInfo()

  if (status === 'abort') {
    if (isPaused()) {
      logWarning(
        [action, 'of', element.params.appName, 'paused!'],
        LogPrefix.DownloadManager
      )
      // i18next.t('notify.update.paused', 'Update paused')
      // i18next.t('notify.install.paused', 'Installation paused')
      notify({ title, body: i18next.t(`notify.${element.type}.paused`) })
    } else {
      logWarning(
        [action, 'of', element.params.appName, 'aborted!'],
        LogPrefix.DownloadManager
      )
      // i18next.t('notify.update.canceled', 'Update canceled')
      // i18next.t('notify.install.canceled', 'Installation canceled')
      notify({ title, body: i18next.t(`notify.${element.type}.canceled`) })
    }
  } else if (status === 'error') {
    logWarning(
      [action, 'of', element.params.appName, 'failed!'],
      LogPrefix.DownloadManager
    )
    // i18next.t('notify.update.failed', 'Update failed')
    // i18next.t('notify.install.failed', 'Installation failed')
    notify({ title, body: i18next.t(`notify.${element.type}.failed`) })
  } else if (status === 'done') {
    // i18next.t('notify.update.finished', 'Update finished')
    // i18next.t('notify.install.finished', 'Installation finished')
    notify({
      title,
      body: i18next.t(`notify.${element.type}.finished`)
    })

    logInfo(
      ['Finished', action, 'of', element.params.appName],
      LogPrefix.DownloadManager
    )
  }
}

export {
  initQueue,
  addToQueue,
  removeFromQueue,
  moveQueueItem,
  getQueueInformation,
  cancelCurrentDownload,
  cancelQueuedDownload,
  hasFailedUpdate,
  trackExternalDownload,
  pauseCurrentDownload,
  resumeCurrentDownload,
  isRunning,
  isPaused,
  holdQueueForTests
}
