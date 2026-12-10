import type { OpenDialogOptions, TitleBarOverlay } from 'electron'

import type { SystemInformation } from 'backend/utils/systeminfo'

import type {
  AntiCheatInfo,
  AppSettings,
  ButtonOptions,
  CloudSyncResult,
  ConnectivityStatus,
  ControllerBattery,
  DetectSavePathsResult,
  SaveBackupEntry,
  DialogType,
  DiskSpaceData,
  DMQueueElement,
  DownloadManagerState,
  ExecResult,
  ExtraInfo,
  GameAchievement,
  GameInfo,
  GamepadActionArgs,
  GameSettings,
  GameStatus,
  ImportGameArgs,
  InstallInfo,
  InstallParams,
  InstallPlatform,
  KnownFixesInfo,
  LaunchOption,
  LaunchParams,
  MoveGameArgs,
  MoveGameOutcome,
  RecentGame,
  Release,
  Runner,
  RunnerCommandStub,
  RuntimeName,
  RunWineCommandArgs,
  SaveSyncArgs,
  StatusPromise,
  ToolArgs,
  Tools,
  UpdateParams,
  UploadedLogData,
  UserInfo,
  WikiInfo,
  WineCommandArgs,
  WineInstallation,
  WineManagerStatus,
  WineVersionInfo
} from '../types'
import type {
  MissingSideloadGame,
  ScannedSideloadGame
} from '../sideload_presets'
import type {
  CatalogLocaleSettings,
  CatalogProduct,
  GogDealsRegion
} from './discounts'
import type { GOGCloudSavesLocation, UserData } from './gog'
import type { NileLoginData, NileRegisterData, NileUserData } from './nile'
import type {
  ItchioLoginData,
  ItchioOAuthCodeData,
  ItchioOAuthLoginData,
  ItchioRegisterData,
  ItchioUserData
} from './itchio'
import type { GameOverride, SelectiveDownload } from './legendary'
import type { GetLogFileArgs } from 'backend/logger/paths'
import type {
  HeroicApplyOptions,
  HeroicApplyResult,
  HeroicBackupDiscoveryResult,
  HeroicBackupValidationReport,
  HeroicExportOptions,
  HeroicExportResult,
  HeroicRollbackSnapshot
} from './importExport'
import type {
  SteamAccount,
  SteamWorkshopAction,
  SteamWorkshopChange,
  SteamWorkshopCommentPage,
  SteamWorkshopItem,
  SteamWorkshopItemPage,
  SteamWorkshopPage,
  SteamWorkshopProgress,
  SteamWorkshopSort,
  SteamWorkshopStatusEntry,
  SteamWorkshopTagGroup,
  SteamWorkshopUserFiles,
  SteamCloudFile,
  SteamCloudSyncDirection,
  SteamCloudSyncStatus,
  SteamDataFetchFailure,
  SteamDLCInfo,
  SteamInstallLibrary,
  SteamLaunchTargets,
  SteamLinuxRuntimeChoice,
  SteamLinuxRuntimeGame,
  SteamLinuxRuntimeSettings,
  SteamLoginData,
  SteamWindowsRuntimeStatus
} from './steam'
import { ParsedProtonShorctut } from './proton_shorctuts'
import type { IOptions as SanitizeHtmlOptions } from 'sanitize-html'

// ts-prune-ignore-next
interface SyncIPCFunctions {
  cancelSavePathsDetection: (appName: string, runner: Runner) => void
  setZoomFactor: (zoomFactor: string) => void
  changeLanguage: (language: string) => void
  notify: (args: { title: string; body: string }) => void
  frontendReady: () => void
  lock: (playing: boolean) => void
  unlock: () => void
  quit: () => void
  openExternalUrl: (url: string) => void
  openFolder: (folder: string) => void
  openSupportPage: () => void
  openReleases: () => void
  openWeblate: () => void
  showAboutWindow: () => void
  focusMainWindow: () => void
  openLoginPage: () => void
  openDiscordLink: () => void
  openPatreonPage: () => void
  openKofiPage: () => void
  openGithubSponsorsPage: () => void
  openWinePrefixFAQ: () => void
  openWebviewPage: (url: string) => void
  openWikiLink: () => void
  openSidInfoPage: () => void
  openCustomThemesWiki: () => void
  showConfigFileInFolder: (appName: string) => void
  removeFolder: ([path, folderName]: [string, string]) => void
  clearCache: (showDialog?: boolean, fromVersionChange?: boolean) => void
  clearAchievementCache: (appName: string) => void
  resetHeroic: () => void
  createNewWindow: (url: string) => void
  logoutGOG: () => void
  logError: (message: unknown) => void
  logInfo: (message: unknown) => void
  showItemInFolder: (item: string) => void
  clipboardWriteText: (text: string) => void
  processShortcut: (combination: string) => void
  addNewApp: (args: GameInfo) => void
  showLogFileInFolder: (args: GetLogFileArgs) => void
  addShortcut: (appName: string, runner: Runner, fromMenu: boolean) => void
  removeShortcut: (appName: string, runner: Runner) => void
  removeFromDMQueue: (appName: string) => void
  reorderDMQueueItem: (
    appName: string,
    targetAppName: string,
    place: 'before' | 'after'
  ) => void
  clearDMFinished: () => void
  abort: (id: string) => void
  'connectivity-changed': (newStatus: ConnectivityStatus) => void
  'set-connectivity-online': () => void
  changeTrayColor: () => void
  setSetting: (args: {
    appName: string
    key: keyof AppSettings
    value: unknown
  }) => void
  resumeCurrentDownload: () => void
  pauseCurrentDownload: () => void
  cancelDownload: (removeDownloaded: boolean) => void
  cancelQueuedDownload: (appName: string, removeDownloaded: boolean) => void
  copySystemInfoToClipboard: () => void
  minimizeWindow: () => void
  showWindow: () => void
  maximizeWindow: () => void
  unmaximizeWindow: () => void
  closeWindow: () => void
  setFullscreen: (enabled: boolean) => void
  setTitleBarOverlay: (options: TitleBarOverlay) => void
  winetricksInstall: (
    runner: Runner,
    appName: string,
    component: string
  ) => void
  changeGameVersionPinnedStatus: (
    appName: string,
    runner: Runner,
    status: boolean
  ) => void
  logoutZoom: () => void
  logoutSteam: () => void
  cancelSteamQrLogin: () => void
  cancelSteamLogin: () => void
  submitSteamGuardCode: (code: string) => void
  logoutSteamAccount: (steamId: string) => void
  setGameMetadataOverride: (args: {
    appName: string
    title?: string
    art_cover?: string
    art_square?: string
  }) => void
}

/*
 * These events should only be used during tests to stub/mock
 *
 * We have to handle them in another interface because these
 * events don't have an IpcMainEvent first argument when handled
 */
interface TestSyncIPCFunctions {
  setLegendaryCommandStub: (stubs: RunnerCommandStub[]) => void
  resetLegendaryCommandStub: () => void
  setGogdlCommandStub: (stubs: RunnerCommandStub[]) => void
  resetGogdlCommandStub: () => void
  setNileCommandStub: (stubs: RunnerCommandStub[]) => void
  resetNileCommandStub: () => void
  setDMQueueStub: (elements: DMQueueElement[]) => void
  resetDMQueueStub: () => void
}

// ts-prune-ignore-next
interface AsyncIPCFunctions {
  kill: (appName: string, runner: Runner) => Promise<void>
  clearImagesCache: () => Promise<void>
  removeImageFromCache: (url: string) => Promise<void>
  checkDiskSpace: (folder: string) => Promise<DiskSpaceData>
  callTool: (args: Tools) => Promise<void>
  runWineCommand: (
    args: WineCommandArgs
  ) => Promise<{ stdout: string; stderr: string }>
  winetricksInstalled: (runner: Runner, appName: string) => Promise<string[]>
  winetricksAvailable: (runner: Runner, appName: string) => Promise<string[]>
  checkGameUpdates: () => Promise<string[]>
  getEpicGamesStatus: () => Promise<boolean>
  updateAll: () => Promise<({ status: 'done' | 'error' | 'abort' } | null)[]>
  getMaxCpus: () => number
  getHeroicVersion: () => string
  getControllerBatteries: () => Promise<ControllerBattery[]>
  getLegendaryVersion: () => Promise<string>
  getGogdlVersion: () => Promise<string>
  getCometVersion: () => Promise<string>
  getNileVersion: () => Promise<string>
  getAureliaVersion: () => Promise<string>
  isFullscreen: () => boolean
  isFrameless: () => boolean
  isMaximized: () => boolean
  isMinimized: () => boolean
  showUpdateSetting: () => boolean
  getLatestReleases: () => Promise<Release[]>
  getCurrentChangelog: () => Promise<Release | null>
  getGameInfo: (appName: string, runner: Runner) => Promise<GameInfo | null>
  getAchievements: (
    appName: string,
    runner: Runner,
    lang?: string
  ) => Promise<GameAchievement[]>
  getExtraInfo: (
    appName: string,
    runner: Runner,
    lang?: string
  ) => Promise<ExtraInfo | null>
  getGameSettings: (
    appName: string,
    runner: Runner
  ) => Promise<GameSettings | null>
  getGOGLinuxInstallersLangs: (appName: string) => Promise<string[]>
  getInstallInfo: (
    appName: string,
    runner: Runner,
    installPlatform: InstallPlatform,
    branch?: string,
    build?: string
  ) => Promise<InstallInfo | null>
  getInstallInfoResult: (
    appName: string,
    runner: Runner,
    installPlatform: InstallPlatform,
    build?: string,
    branch?: string
  ) => Promise<{ info: InstallInfo | null; error?: string }>
  getUserInfo: () => Promise<UserInfo | undefined>
  getAmazonUserInfo: () => Promise<NileUserData | undefined>
  getItchioUserInfo: () => Promise<ItchioUserData | undefined>
  getZoomUserInfo: () => Promise<{ username: string } | undefined>
  getSteamUserInfo: () => Promise<{ username: string } | undefined>
  isSteamSupported: () => Promise<boolean>
  getSteamDlcInfo: (
    appName: string,
    noCache?: boolean
  ) => Promise<SteamDLCInfo[]>
  getSteamCloudSyncStatus: (appName: string) => Promise<SteamCloudSyncStatus>
  runSteamCloudSync: (
    appName: string,
    direction: SteamCloudSyncDirection
  ) => Promise<SteamCloudSyncStatus>
  resolveSteamCloudSync: (
    appName: string,
    resolve: 'cloud' | 'local'
  ) => Promise<SteamCloudSyncStatus>
  listSteamCloudFiles: (appName: string) => Promise<SteamCloudFile[]>
  getSteamInstallLibraries: () => Promise<SteamInstallLibrary[]>
  getSteamDownloadLimit: () => Promise<number>
  browseSteamWorkshop: (
    appId: string,
    options: {
      search?: string
      sort: SteamWorkshopSort
      count: number
      cursor: string
      tags?: string[]
    }
  ) => Promise<SteamWorkshopPage>
  getSteamWorkshopTags: (appId: string) => Promise<SteamWorkshopTagGroup[]>
  getSteamWorkshopStatus: (appId: string) => Promise<SteamWorkshopStatusEntry[]>
  getSteamWorkshopDetails: (ids: string[]) => Promise<SteamWorkshopPage>
  getSteamWorkshopItemPage: (id: string) => Promise<SteamWorkshopItemPage>
  getSteamWorkshopFavorites: (appId: string) => Promise<SteamWorkshopItem[]>
  getSteamWorkshopUserFiles: (
    profile: string,
    appId: string,
    page: number,
    count: number
  ) => Promise<SteamWorkshopUserFiles>
  getSteamWorkshopChanges: (
    id: string,
    start: number,
    count: number
  ) => Promise<{ changes: SteamWorkshopChange[]; total: number }>
  getSteamWorkshopComments: (
    id: string,
    start: number,
    count: number
  ) => Promise<SteamWorkshopCommentPage>
  postSteamWorkshopComment: (
    id: string,
    text: string
  ) => Promise<{ status: 'done' | 'error'; error?: string; denied?: boolean }>
  voteSteamWorkshopItem: (
    id: string,
    up: boolean
  ) => Promise<{ status: 'done' | 'error'; error?: string; denied?: boolean }>
  setSteamWorkshopFavorite: (
    id: string,
    favorite: boolean
  ) => Promise<{ status: 'done' | 'error'; error?: string; denied?: boolean }>
  runSteamWorkshopAction: (
    appId: string,
    itemId: string,
    action: SteamWorkshopAction
  ) => Promise<{ status: 'done' | 'error'; error?: string }>
  setSteamDownloadLimit: (kbit: number) => Promise<number>
  getSteamPlatformSwitchInstall: () => Promise<'play' | 'switch' | undefined>
  setSteamPlatformSwitchInstall: (
    mode: 'play' | 'switch'
  ) => Promise<'play' | 'switch'>
  focusGameWindow: () => Promise<void>
  setSteamDlcEnabled: (dlcAppId: string, enabled: boolean) => Promise<void>
  getSteamLinuxRuntimeSettings: () => Promise<SteamLinuxRuntimeSettings>
  setSteamLinuxRuntimeSetting: (
    key: 'enabled' | 'autoInstall',
    value: boolean
  ) => Promise<SteamLinuxRuntimeSettings>
  getSteamLinuxRuntime: (appName: string) => Promise<SteamLinuxRuntimeGame>
  setSteamLinuxRuntime: (
    appName: string,
    choice: SteamLinuxRuntimeChoice
  ) => Promise<SteamLinuxRuntimeGame>
  getSteamLaunchTargets: (appName: string) => Promise<SteamLaunchTargets>
  setSteamLaunchTarget: (appName: string, targetId: string) => void
  applySteamLaunchTarget: (appName: string) => void
  getSteamRuntimeStatus: () => Promise<SteamWindowsRuntimeStatus>
  installSteamWineRuntime: () => Promise<{
    status: 'done' | 'error'
    error?: string
  }>
  loginSteamWineRuntime: () => Promise<{
    status: 'done' | 'error'
    error?: string
  }>
  isLoggedIn: () => boolean
  login: (sid: string) => Promise<{
    status: 'done' | 'failed'
    data: UserInfo | undefined
  }>
  authGOG: (code: string) => Promise<{
    status: 'done' | 'error'
    data?: UserData
  }>
  authAmazon: (data: NileRegisterData) => Promise<{
    status: 'done' | 'failed'
    user: NileUserData | undefined
  }>
  authItchio: (data: ItchioRegisterData) => Promise<{
    status: 'done' | 'failed'
    user: ItchioUserData | undefined
  }>
  itchioAddGameToCatalog: (appName: string) => Promise<{
    status: 'done' | 'failed'
    error?: string
  }>
  getItchioOAuthUrl: () => Promise<ItchioOAuthLoginData>
  authItchioOAuth: (data: ItchioOAuthCodeData) => Promise<{
    status: 'done' | 'failed'
    user: ItchioUserData | undefined
  }>
  authZoom: (url: string) => Promise<{ status: 'done' | 'error' }>
  loginSteam: (credentials: SteamLoginData) => Promise<{
    status: 'done' | 'error'
    error?: string
  }>
  loginSteamQr: () => Promise<{ status: 'done' | 'error'; error?: string }>
  logoutLegendary: () => Promise<void>
  logoutAmazon: () => Promise<void>
  logoutItchio: () => Promise<void>

  getAlternativeWine: () => Promise<WineInstallation[]>
  readConfig: (config_class: 'library' | 'user') => Promise<GameInfo[] | string>
  requestAppSettings: () => AppSettings
  requestGameSettings: (appName: string) => Promise<GameSettings>
  writeConfig: (args: { appName: string; config: Partial<AppSettings> }) => void
  refreshLibrary: (library?: Runner | 'all') => Promise<void>
  launch: (args: LaunchParams) => StatusPromise
  openDialog: (args: OpenDialogOptions) => Promise<string | false>
  install: (args: InstallParams) => Promise<void>
  uninstall: (
    appName: string,
    runner: Runner,
    shouldRemovePrefix: boolean,
    shoudlRemoveSetting: boolean
  ) => Promise<void>
  repair: (appName: string, runner: Runner) => Promise<void>
  moveInstall: (args: MoveGameArgs) => Promise<MoveGameOutcome>
  importGame: (args: ImportGameArgs) => StatusPromise
  updateGame: (args: UpdateParams) => Promise<void>
  changeInstallPath: (args: MoveGameArgs) => Promise<void>
  egsSync: (arg: string) => Promise<string>
  syncGOGSaves: (
    gogSaves: GOGCloudSavesLocation[],
    appname: string,
    arg: string
  ) => Promise<CloudSyncResult>
  syncSaves: (args: SaveSyncArgs) => Promise<CloudSyncResult>
  getSaveBackups: (
    appName: string,
    runner: Runner
  ) => Promise<SaveBackupEntry[]>
  getSaveBackupPath: (appName: string) => Promise<string>
  detectSavePaths: (
    appName: string,
    runner: Runner
  ) => Promise<DetectSavePathsResult>
  restoreSaveBackup: (
    appName: string,
    runner: Runner,
    backupId: string
  ) => Promise<{
    status: 'done' | 'error'
    error?: string
    alreadyCurrent?: boolean
  }>
  gamepadAction: (args: GamepadActionArgs) => Promise<void>
  runWineCommandForGame: (args: RunWineCommandArgs) => Promise<ExecResult>
  getShellPath: (path: string) => Promise<string>
  getWebviewPreloadPath: () => string
  clipboardReadText: () => Promise<string>
  getCustomThemes: () => Promise<string[]>
  getThemeCSS: (theme: string) => Promise<string>
  isNative: (args: { appName: string; runner: Runner }) => boolean
  getLogContent: (args: GetLogFileArgs) => Promise<string>
  installWineVersion: (release: WineVersionInfo) => Promise<void>
  refreshWineVersionInfo: (fetch?: boolean) => Promise<void>
  removeWineVersion: (release: WineVersionInfo) => Promise<void>
  'wine.isValidVersion': (release: WineInstallation) => Promise<boolean>
  shortcutsExists: (appName: string, runner: Runner) => boolean
  addToSteam: (appName: string, runner: Runner) => Promise<boolean>
  removeFromSteam: (appName: string, runner: Runner) => Promise<boolean>
  isAddedToSteam: (appName: string, runner: Runner) => Promise<boolean>
  getAnticheatInfo: (appNamespace: string) => Promise<AntiCheatInfo | null>
  getKnownFixes: (appName: string, runner: Runner) => KnownFixesInfo | null
  getGameMetadataOverride: (appName: string) => Promise<{
    title?: string
    art_cover?: string
    art_square?: string
  } | null>
  getAllGameOverrides: () => Promise<
    Record<
      string,
      {
        title?: string
        art_cover?: string
        art_square?: string
      }
    >
  >
  getEosOverlayStatus: () => {
    isInstalled: boolean
    version?: string
    install_path?: string
  }
  getLatestEosOverlayVersion: () => Promise<string>
  updateEosOverlayInfo: () => Promise<void>
  installEosOverlay: () => Promise<string | undefined>
  removeEosOverlay: () => Promise<boolean>
  enableEosOverlay: (
    appName: string
  ) => Promise<{ wasEnabled: boolean; installNow?: boolean }>
  disableEosOverlay: (appName: string) => Promise<void>
  isEosOverlayEnabled: (appName?: string) => Promise<boolean>
  downloadRuntime: (runtime_name: RuntimeName) => Promise<boolean>
  isRuntimeInstalled: (runtime_name: RuntimeName) => Promise<boolean>
  getDMQueueInformation: () => {
    elements: DMQueueElement[]
    finished: DMQueueElement[]
    state: DownloadManagerState
  }
  'get-connectivity-status': () => {
    status: ConnectivityStatus
    retryIn: number
  }
  getSystemInfo: (cache?: boolean) => Promise<SystemInformation>
  removeRecent: (appName: string) => Promise<void>
  getWikiGameInfo: (
    title: string,
    appName: string,
    runner: Runner
  ) => Promise<WikiInfo | null>
  getDefaultSavePath: (
    appName: string,
    runner: Runner,
    alreadyDefinedGogSaves: GOGCloudSavesLocation[]
  ) => Promise<string | GOGCloudSavesLocation[]>
  isGameAvailable: (args: {
    appName: string
    runner: Runner
  }) => Promise<boolean>
  toggleDXVK: (args: ToolArgs) => Promise<boolean>
  toggleVKD3D: (args: ToolArgs) => Promise<boolean>
  toggleDXVKNVAPI: (args: ToolArgs) => Promise<boolean>
  pathExists: (path: string) => Promise<boolean>
  getLaunchOptions: (appName: string, runner: Runner) => Promise<LaunchOption[]>
  getGameOverride: () => Promise<GameOverride>
  getGameSdl: (appName: string) => Promise<SelectiveDownload[]>
  getPlaytimeFromRunner: (
    runner: Runner,
    appName: string
  ) => Promise<number | undefined>
  getAmazonLoginData: () => Promise<NileLoginData>
  getItchioLoginData: () => Promise<ItchioLoginData>
  hasExecutable: (executable: string) => Promise<boolean>
  getPrimaryDisplay: () => Promise<{
    width: number
    height: number
    scaleFactor: number
  }>

  setPrivateBranchPassword: (appName: string, password: string) => void
  getPrivateBranchPassword: (appName: string) => string

  getAvailableCyberpunkMods: () => Promise<string[]>
  setCyberpunkModConfig: (props: {
    enabled: boolean
    modsToLoad: string[]
  }) => Promise<void>

  uploadLogFile: (
    name: string,
    args: GetLogFileArgs
  ) => Promise<false | [string, UploadedLogData]>
  deleteUploadedLogFile: (url: string) => Promise<boolean>
  getUploadedLogFiles: () => Promise<Record<string, UploadedLogData>>
  getCustomCSS: () => Promise<string>
  isIntelMac: () => boolean
  isLinuxArm: () => boolean
  getSteamUsers: () => Promise<SteamAccount[]>
  getGogDealsRegion: () => Promise<GogDealsRegion | null>
  getGogDiscounts: (
    locale: CatalogLocaleSettings,
    hideOwned?: boolean
  ) => Promise<CatalogProduct[]>
  getGogWishlist: () => Promise<string[]>
  getGmgDiscounts: (currencyCode?: string) => Promise<CatalogProduct[]>
  getHumbleDiscounts: (currencyCode?: string) => Promise<CatalogProduct[]>
  sanitizeHtml: (input: string, options?: SanitizeHtmlOptions) => string
  'steamgriddb.hasApiKey': () => Promise<boolean>
  'steamgriddb.setApiKey': (key: string) => Promise<void>
  'steamgriddb.searchGame': (
    query: string
  ) => Promise<Array<{ id: number; name: string }>>
  'steamgriddb.getGrids': (args: {
    gameId: number
    styles?: string[]
    dimensions?: string[]
  }) => Promise<Array<{ id: number; url: string; thumb: string }>>
  'steamgriddb.getHeroes': (args: {
    gameId: number
    styles?: string[]
    dimensions?: string[]
  }) => Promise<Array<{ id: number; url: string; thumb: string }>>
  getProtonShortcuts: (prefix: string) => Promise<Array<ParsedProtonShorctut>>
  getHomeDir: () => Promise<string>
  listHeroicBackups: () => Promise<HeroicBackupDiscoveryResult>
  getWineImportProgress: () => Promise<{
    completed: number
    total: number
    pending: string[]
  }>
  exportHeroicBackup: (
    options: HeroicExportOptions
  ) => Promise<HeroicExportResult>
  validateHeroicBackup: (
    sourcePath: string
  ) => Promise<HeroicBackupValidationReport>
  applyHeroicBackup: (options: HeroicApplyOptions) => Promise<HeroicApplyResult>
  getRollbackSnapshot: () => Promise<HeroicRollbackSnapshot | null>
  rollbackHeroicBackup: () => Promise<HeroicApplyResult>
  restartHeroic: () => Promise<void>
  getSideloadPresetArtwork: (presetId: string) => Promise<{
    square: string
    hero: string
  }>
  downloadSideloadPresetInstaller: (
    presetId: string
  ) => Promise<{ installerPath: string }>
  runSideloadPresetInstaller: (
    presetId: string,
    silent?: boolean
  ) => Promise<{ status: 'done' | 'error'; error?: string }>
  detectSideloadPresetExecutable: (presetId: string) => Promise<string | null>
  getSideloadPresetStatuses: () => Promise<
    Record<
      string,
      { installed: boolean; prefixExists: boolean; prefix?: string }
    >
  >
  scanSideloadPresetGames: (presetId: string) => Promise<{
    games: ScannedSideloadGame[]
    missing: MissingSideloadGame[]
    prefix?: string
    error?: string
  }>
  addScannedSideloadGames: (
    presetId: string,
    gameIds: string[]
  ) => Promise<{ added: string[]; error?: string }>
}

interface FrontendMessages {
  gameStatusUpdate: (status: GameStatus) => void
  wineVersionsUpdated: () => void
  showDialog: (
    title: string,
    message: string,
    type: DialogType,
    buttons?: Array<ButtonOptions>
  ) => void
  changedDMQueueInformation: (
    elements: DMQueueElement[],
    state: DownloadManagerState
  ) => void
  maximized: () => void
  unmaximized: () => void
  fullscreen: (status: boolean) => void
  refreshLibrary: (runner?: Runner) => void
  openScreen: (screen: string) => void
  'connectivity-changed': (status: {
    status: ConnectivityStatus
    retryIn: number
  }) => void
  launchGame: (appName: string, runner: Runner, args: string[]) => void
  installGame: (appName: string, runner: Runner) => void
  recentGamesChanged: (newRecentGames: RecentGame[]) => void
  pushGameToLibrary: (info: GameInfo) => void
  progressOfWinetricks: (payload: {
    messages: string[]
    installingComponent: string
  }) => void
  progressOfWineManager: (version: string, progress: WineManagerStatus) => void
  wineImportProgress: (state: {
    completed: number
    total: number
    pending: string[]
  }) => void
  'installing-winetricks-component': (component: string) => void
  logFileUploaded: (url: string, data: UploadedLogData) => void
  logFileUploadDeleted: (url: string) => void
  progressUpdate: (progress: GameStatus) => void
  steamQrChallenge: (url: string) => void
  steamQrScanned: () => void
  steamGuardRequired: (type: string) => void
  steamLoginStatus: (status: { state: string; message?: string }) => void
  steamCloudSyncStatusChanged: (status: SteamCloudSyncStatus) => void
  steamWorkshopProgress: (progress: SteamWorkshopProgress) => void
  steamDataFetchFailed: (failure: SteamDataFetchFailure) => void
  metadataChanged: (
    overrides: Record<
      string,
      { title?: string; art_cover?: string; art_square?: string }
    >
  ) => void
  itchioOAuthCallback: (url: string) => void
  presetDownloadProgress: (progress: {
    presetId: string
    progress: number
  }) => void

  // Used inside tests, so we can be a bit lenient with the type checking here
  message: (...params: unknown[]) => void
}

export type {
  SyncIPCFunctions,
  TestSyncIPCFunctions,
  AsyncIPCFunctions,
  FrontendMessages
}
