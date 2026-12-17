import {
  ExtraInfo,
  GameInfo,
  InstallPlatform,
  GameSettings,
  ExecResult,
  InstallArgs,
  InstallInfo,
  LaunchOption,
  MoveUnify,
  GOGAchievement,
  CloudSyncResult
} from 'common/types'
import { GOGCloudSavesLocation } from './gog'
import type LogWriter from 'backend/logger/log_writer'
import type { MinimalGameInfo } from 'backend/libraries/schemas'
import type Library from 'backend/libraries/library'

export interface InstallResult {
  status: 'done' | 'error' | 'abort'
  error?: string
  /** Aurelia's error type, e.g. `disk_full`. */
  kind?: string
  /** Steam move notes for the user. */
  warnings?: string[]
}

export type RemoveArgs = {
  shouldRemovePrefix?: boolean
  deleteFiles?: boolean
}

export interface BaseGame {
  getSettings: () => Promise<GameSettings>
  getGameInfo: () => GameInfo
  getExtraInfo: (lang?: string) => Promise<ExtraInfo>
  importGame: (path: string, platform: InstallPlatform) => Promise<ExecResult>
  onInstallOrUpdateOutput: (
    action: 'installing' | 'updating',
    data: string,
    totalDownloadSize: number
  ) => void
  install: (args: InstallArgs) => Promise<InstallResult>
  isNative: () => boolean
  addShortcuts: (fromMenu?: boolean) => Promise<void>
  removeShortcuts: () => Promise<void>
  launch: (
    logWriter: LogWriter,
    launchArguments?: LaunchOption,
    args?: string[],
    skipVersionCheck?: boolean
  ) => Promise<boolean>
  moveInstall: (
    newInstallPath: string,
    options?: { restartSteam?: boolean; unify?: MoveUnify }
  ) => Promise<InstallResult>
  repair: () => Promise<ExecResult>
  syncSaves: (
    arg: string,
    path: string,
    gogSaves?: GOGCloudSavesLocation[]
  ) => Promise<CloudSyncResult>
  uninstall: (args: RemoveArgs) => Promise<ExecResult>
  update: (updateOverwrites?: {
    build?: string
    branch?: string
    language?: string
    dlcs?: string[]
    dependencies?: string[]
  }) => Promise<InstallResult>
  forceUninstall: () => Promise<void>
  stop: (stopWine?: boolean) => Promise<void>
  isGameAvailable: () => Promise<boolean>
  getAchievements?: (lang: string) => Promise<GOGAchievement[]>
}

type StorageLibrarySupport =
  | {
      supportsStorageLibraries: false
    }
  | {
      supportsStorageLibraries: true
      importFromStorageLibrary: (
        library: Library,
        gameInfo: MinimalGameInfo
      ) => Promise<true | string>
      removeFromStorageLibrary: () => Promise<true | string>
    }

export type Game = BaseGame & StorageLibrarySupport

interface BackupFile {
  source: () => string
  destInZip: string
}

interface CredentialBackupFile extends BackupFile {
  indicatesLogin?: boolean
}

interface LibraryCacheBackupFile extends BackupFile {
  kind?: 'file' | 'dir'
}

interface InstalledGamesBackupFile extends BackupFile {
  countGames: () => number
}

export interface RunnerBackupPaths {
  credentials: CredentialBackupFile[]
  libraryCache: LibraryCacheBackupFile[]
  installedGames?: InstalledGamesBackupFile
  sideloadLibrary?: InstalledGamesBackupFile
}

export interface LibraryManager {
  init: () => Promise<void>
  getBackupPaths: () => RunnerBackupPaths
  getGame: (id: string) => Game
  refresh: () => Promise<ExecResult | null>
  getGameInfo: (appName: string, forceReload?: boolean) => GameInfo | undefined
  getInstallInfo: (
    appName: string,
    installPlatform: InstallPlatform,
    options: {
      branch?: string
      build?: string
      lang?: string
      retries?: number
    }
  ) => Promise<InstallInfo | undefined>
  listUpdateableGames: () => Promise<string[]>
  changeGameInstallPath: (appName: string, newPath: string) => Promise<void>
  changeVersionPinnedStatus: (appName: string, status: boolean) => void
  installState: (appName: string, state: boolean) => void
  getLaunchOptions: (
    appName: string
  ) => LaunchOption[] | Promise<LaunchOption[]>
}
