import { logInfo, LogPrefix, logWarning } from 'backend/logger'
import type LogWriter from 'backend/logger/log_writer'
import { describeError } from './utils'
import { getAureliaPresence, runAurelia, setAureliaPresence } from './aurelia'
import { configStore } from './electronStores'

// Offline-mode games currently running
let offlineGames = 0

/** Re-announce the configured presence. */
async function announcePresence(): Promise<void> {
  // `account` announces the configured presence
  await runAurelia(['account'])
}

/** Restore online presence once. */
async function restoreOnlinePresence(): Promise<void> {
  try {
    await setAureliaPresence('online')
    configStore.delete('presenceRestore')
    logInfo('Steam presence restored to online', LogPrefix.Steam)
    await announcePresence()
  } catch (error) {
    logWarning(
      ['Could not restore Steam presence', describeError(error)],
      LogPrefix.Steam
    )
  }
}

/** Appear offline while a game runs. */
export async function enterOfflinePresence(
  logWriter: LogWriter
): Promise<void> {
  offlineGames++
  if (offlineGames > 1) return
  try {
    if ((await getAureliaPresence()) === 'offline') {
      await logWriter.logInfo('Steam presence already offline')
      return
    }
    await setAureliaPresence('offline')
    // Survives a crash mid-game
    configStore.set('presenceRestore', true)
    await announcePresence()
    await logWriter.logInfo('Offline mode: Steam presence set to offline')
  } catch (error) {
    const message = describeError(error)
    logWarning(['Could not set Steam presence', message], LogPrefix.Steam)
    await logWriter.logWarning(`Steam presence not changed: ${message}`)
  }
}

/** Undo `enterOfflinePresence` after exit. */
export async function leaveOfflinePresence(): Promise<void> {
  offlineGames = Math.max(0, offlineGames - 1)
  if (offlineGames > 0) return
  if (!configStore.get('presenceRestore', false)) return
  await restoreOnlinePresence()
}

/** Fix presence left by a crash. */
export async function recoverOfflinePresence(): Promise<void> {
  if (offlineGames > 0) return
  if (!configStore.get('presenceRestore', false)) return
  await restoreOnlinePresence()
}
