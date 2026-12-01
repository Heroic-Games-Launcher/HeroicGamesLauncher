import {
  ExtraInfo,
  GameInfo,
  InstallPlatform,
  GameSettings,
  ExecResult,
  InstallArgs,
  InstallInfo,
  LaunchOption,
  GOGAchievement,
  CloudSyncResult
} from 'common/types'
import { GOGCloudSavesLocation } from './gog'
import type LogWriter from 'backend/logger/log_writer'

export interface InstallResult {
  status: 'done' | 'error' | 'abort'
  error?: string
}

export type RemoveArgs = {
  shouldRemovePrefix?: boolean
  deleteFiles?: boolean
}

export interface Game {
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
  moveInstall: (newInstallPath: string) => Promise<InstallResult>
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
  getPartialDownloadCapabilities: () => { move: boolean; delete: boolean }
  // folders are the parent of the game install folder
  movePartialDownload: (
    oldFolder: string,
    newFolder: string,
    gameInfo: GameInfo
  ) => Promise<{ status: 'success' } | { status: 'error'; error: string }>
  deletePartialDownload: (
    oldFolder: string,
    gameInfo: GameInfo
  ) => Promise<{ status: 'success' } | { status: 'error'; error: string }>
}
