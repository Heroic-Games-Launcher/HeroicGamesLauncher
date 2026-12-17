import {
  ExecResult,
  GameInfo,
  InstallInfo,
  InstallPlatform,
  LaunchOption
} from 'common/types'
import { LibraryManager, RunnerBackupPaths } from 'common/types/game_manager'
import { logError, LogPrefix, logWarning } from 'backend/logger'
import { HumbleBundleUser } from './user'
import HumbleBundleGame from './games'
import {
  changeInstallPath,
  getGameInfo,
  getInstallInfo,
  listUpdateableGames,
  loadState,
  refreshLibrary,
  removeInstalled,
  updateLibraryEntry
} from './library_state'

const defaultExecResult: ExecResult = { stderr: '', stdout: '' }

export default class HumbleBundleLibraryManager implements LibraryManager {
  async init(): Promise<void> {
    loadState()
  }

  getBackupPaths(): RunnerBackupPaths {
    // Login lives in session cookies
    return {
      credentials: [],
      libraryCache: []
    }
  }

  getGame(id: string): HumbleBundleGame {
    return new HumbleBundleGame(id)
  }

  async refresh(): Promise<ExecResult> {
    if (!(await HumbleBundleUser.isLoggedIn())) {
      return defaultExecResult
    }

    try {
      await refreshLibrary()
    } catch (error) {
      logError(
        ['Failed to refresh Humble library:', error],
        LogPrefix.HumbleBundle
      )
      return { stdout: '', stderr: `${error}` }
    }

    return defaultExecResult
  }

  getGameInfo(appName: string): GameInfo | undefined {
    return getGameInfo(appName)
  }

  async getInstallInfo(
    appName: string,
    installPlatform: InstallPlatform
  ): Promise<InstallInfo | undefined> {
    return getInstallInfo(appName, installPlatform)
  }

  async listUpdateableGames(): Promise<string[]> {
    return listUpdateableGames()
  }

  changeVersionPinnedStatus(): void {
    logWarning('changeVersionPinnedStatus not implemented on Humble')
  }

  installState(appName: string, state: boolean): void {
    if (!state) {
      removeInstalled(appName)
    }
    updateLibraryEntry(appName)
  }

  getLaunchOptions(): LaunchOption[] {
    return []
  }

  async changeGameInstallPath(appName: string, newPath: string): Promise<void> {
    changeInstallPath(appName, newPath)
  }
}
