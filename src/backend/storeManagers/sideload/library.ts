import { ExecResult, GameInfo } from 'common/types'
import { readFileSync, readdirSync } from 'graceful-fs'
import { dirname, join } from 'path'
import { libraryStore } from './electronStores'
import { logWarning, LogPrefix } from 'backend/logger'
import { addShortcuts } from 'backend/shortcuts/shortcuts/shortcuts'
import { sendFrontendMessage } from 'backend/ipc'
import { isMac } from 'backend/constants/environment'
import { LibraryManager, RunnerBackupPaths } from 'common/types/game_manager'
import { BACKUP_PATHS } from 'backend/importExport/constants'
import { sideloadLibraryPath } from './constants'
import SideloadGame from './games'

export default class SideloadLibraryManager implements LibraryManager {
  init = () => Promise.resolve()

  getGame(id: string): SideloadGame {
    return new SideloadGame(id)
  }

  addNewApp({
    app_name,
    title,
    install: { executable, platform, install_path },
    art_cover,
    art_square,
    browserUrl,
    is_installed = true,
    canRunOffline: providedCanRunOffline,
    description,
    customUserAgent,
    launchFullScreen,
    presetId,
    sourcePresetId,
    storeGameId,
    launchUrl,
    folder_name: providedFolderName
  }: GameInfo): void {
    const game: GameInfo = {
      runner: 'sideload',
      app_name,
      title,
      install: {
        executable,
        platform,
        is_dlc: false,
        install_path
      },
      folder_name:
        providedFolderName ??
        (executable !== undefined ? dirname(executable) : undefined),
      art_cover,
      is_installed: is_installed !== undefined ? is_installed : true,
      art_square,
      canRunOffline: providedCanRunOffline ?? !browserUrl,
      browserUrl,
      description,
      customUserAgent,
      launchFullScreen,
      ...(presetId ? { presetId } : {}),
      ...(sourcePresetId ? { sourcePresetId } : {}),
      ...(storeGameId ? { storeGameId } : {}),
      ...(launchUrl ? { launchUrl } : {})
    }

    if (isMac && executable?.endsWith('.app')) {
      const macAppExecutable = readdirSync(
        join(executable, 'Contents', 'MacOS')
      )[0]
      game.install.executable = join(
        executable,
        'Contents',
        'MacOS',
        macAppExecutable
      )
    }

    const current = libraryStore.get('games', [])

    const gameIndex = current.findIndex((value) => value.app_name === app_name)

    // edit app in case it exists
    if (gameIndex !== -1) {
      current[gameIndex] = { ...current[gameIndex], ...game }
    } else {
      current.push(game)
    }

    // Persist before creating shortcuts: addShortcuts reads the game info back
    // from the store, so it has to exist first.
    libraryStore.set('games', current)

    if (gameIndex === -1) {
      void addShortcuts(new SideloadGame(app_name)).catch((error) => {
        logWarning(['Failed to add shortcuts:', error], LogPrefix.Sideload)
      })
    }

    sendFrontendMessage('refreshLibrary', 'sideload')

    return
  }

  installState() {
    logWarning(`installState not implemented on Sideload Library Manager`)
  }

  async refresh() {
    logWarning(`refresh not implemented on Sideload Library Manager`)
    return null
  }

  getGameInfo(): GameInfo {
    logWarning(`getGameInfo not implemented on Sideload Library Manager`)
    return {
      app_name: '',
      runner: 'sideload',
      art_cover: '',
      art_square: '',
      install: {},
      is_installed: false,
      title: '',
      canRunOffline: false
    }
  }

  async listUpdateableGames(): Promise<string[]> {
    logWarning(
      `listUpdateableGames not implemented on Sideload Library Manager`
    )
    return []
  }

  async runRunnerCommand(): Promise<ExecResult> {
    logWarning(`runRunnerCommand not implemented on Sideload Library Manager`)
    return { stdout: '', stderr: '' }
  }

  async changeGameInstallPath(): Promise<void> {
    logWarning(
      `changeGameInstallPath not implemented on Sideload Library Manager`
    )
  }

  async getInstallInfo(): Promise<undefined> {
    logWarning(`getInstallInfo not implemented on Sideload Library Manager`)
    return undefined
  }

  getLaunchOptions = () => []

  changeVersionPinnedStatus() {
    logWarning(
      'changeVersionPinnedStatus not implemented on Sideload Library Manager'
    )
  }

  getBackupPaths(): RunnerBackupPaths {
    return {
      credentials: [],
      libraryCache: [],
      sideloadLibrary: {
        source: () => sideloadLibraryPath,
        destInZip: BACKUP_PATHS.sideloadLibrary.library,
        countGames: () => {
          try {
            const data = JSON.parse(
              readFileSync(sideloadLibraryPath, 'utf-8')
            ) as { games?: unknown[] }
            return Array.isArray(data.games) ? data.games.length : 0
          } catch {
            return 0
          }
        }
      }
    }
  }
}
