import {
  GOGCloudSavesLocation,
  GogInstallInfo,
  GogInstallPlatform
} from './types/gog'
import {
  LegendaryInstallPlatform,
  GameMetadataInner,
  LegendaryInstallInfo
} from './types/legendary'
import { NileInstallInfo, NileInstallPlatform } from './types/nile'
import {
  ItchioGameClassification,
  ItchioGameSource,
  ItchioGameStatus,
  ItchioInstallInfo
} from './types/itchio'
import type { DisplayUnits } from './format'
import {
  ZoomInstallPlatform,
  ZoomInstalledInfo,
  ZoomInstallInfo
} from './types/zoom'
import {
  SteamDrmInfo,
  SteamInstallInfo,
  SteamLinuxRuntimeChoice
} from './types/steam'
import { TitleBarOverlay } from 'electron'
import { ChildProcess } from 'child_process'
import type { HeroicHowLongToBeatEntry } from 'backend/wiki_game_info/howlongtobeat/utils'
import type { Path } from 'backend/schemas'
import type LogWriter from 'backend/logger/log_writer'
import type { SteamRuntimeName } from './types/umu'

export type Runner =
  | 'legendary'
  | 'gog'
  | 'sideload'
  | 'nile'
  | 'zoom'
  | 'itchio'
  | 'steam'
  | 'humble-bundle'

// NOTE: Do not put enum's in this module or it will break imports

export type DialogType = 'MESSAGE' | 'ERROR'

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'dangerSubtle'
  | 'warning'
  | 'success'
  | 'info'
  | 'link'
  | 'tertiary'

export interface ButtonOptions {
  text: string
  onClick?: () => void
  variant?: ButtonVariant
}

export type LaunchParams = {
  appName: string
  launchArguments?: LaunchOption
  runner: Runner
  skipVersionCheck?: boolean
  args?: string[]
}

export type LaunchOption =
  | BaseLaunchOption
  | AltExeLaunchOption
  | DLCLaunchOption

// Option to append extra parameters to the launch command
interface BaseLaunchOption {
  type?: 'basic'
  name: string
  parameters: string
  // Steam launch entry id
  steamLaunchId?: string
}

// Option to launch an alternative executable instead
interface AltExeLaunchOption {
  type: 'altExe'
  executable: Path
}

// Option to launch a DLC (another game) instead of the base game
interface DLCLaunchOption {
  type: 'dlc'
  dlcAppName: string
  dlcTitle: string
}

interface About {
  description: string
  shortDescription: string
}

export type Release = {
  type: 'stable' | 'beta'
  html_url: string
  name: string
  tag_name: string
  published_at: string
  prerelease: boolean
  id: number
  body?: string
}

export type ExperimentalFeatures = {
  enableHelp: boolean
  cometSupport: boolean
  steamExperimentalSupport?: boolean
  umuSupport?: boolean
  /**
   * @deprecated Zoom Platform is no longer experimental. Nothing reads this
   * flag; it stays optional so old configs keep loading until it is removed.
   */
  zoomPlatform?: boolean
}

export interface AppSettings extends GameSettings {
  analyticsOptIn: boolean
  addDesktopShortcuts: boolean
  addStartMenuShortcuts: boolean
  addSteamShortcuts: boolean
  altGogdlBin: string
  altCometBin: string
  altLegendaryBin: string
  legendaryApiTimeout?: number
  altNileBin: string
  altButlerBin: string
  altAureliaBin: string
  autoUpdateGames: boolean
  backupSaves: boolean
  maxSaveBackupSize: number
  checkForUpdatesOnStartup: boolean
  checkUpdatesInterval: number
  customCSS: string
  customThemesPath: string
  customWinePaths: string[]
  darkTrayIcon: boolean
  defaultInstallPath: string
  defaultSteamPath: string
  sharedWinePrefix: string
  defaultWinePrefix: string // only here for backwards compatibility, don't use in new code
  defaultWinePrefixDir: string
  disableController: boolean
  disableGuideButton: boolean
  disablePlaytimeSync: boolean
  disableSmoothScrolling: boolean
  disableLogs: boolean
  disableDiscounts: boolean
  enableGOGAffiliate: boolean
  enableHumbleAffiliate: boolean
  disableAnimations: boolean
  discordRPC: boolean
  disableGOGPresence: boolean
  downloadNoHttps: boolean
  downloadProtonToSteam: boolean
  egsLinkedPath: string
  enableUpdates: boolean
  exitToTray: boolean
  gamepadRepeatDelay: number
  gamepadInitialRepeatDelay: number
  gamepadDeadzone: number
  gamepadButtonMapping: Partial<Record<RemappableGamepadAction, number | null>>
  noTrayIcon: boolean
  experimentalFeatures?: ExperimentalFeatures
  framelessWindow: boolean
  hideChangelogsOnStartup: boolean
  hideWindowOnProtocolLaunch: boolean
  libraryTopSection: LibraryTopSectionOptions
  maxRecentGames: number
  maxWorkers: number
  downloadUnits: DisplayUnits
  minimizeOnLaunch: boolean
  startInConsoleMode: boolean
  enableControllerInConsoleMode: boolean
  startInTray: boolean
  allowInstallationBrokenAnticheat: boolean
  disableUMU: boolean
  verboseLogs: boolean
  defaultSteamRuntime: SteamRuntimeName | false
  showValveProton: boolean
  steamGridDbApiKey: string
  steamGridDbContentFilters: SGDBContentFilter[]
}

export type LibraryTopSectionOptions =
  | 'disabled'
  | 'recently_played'
  | 'recently_played_installed'
  | 'favourites'

export type ExecResult = {
  stderr: string
  stdout: string
  fullCommand?: string
  error?: string
  abort?: boolean
  exitCode?: number
}

export interface ExtraInfo {
  about?: About
  reqs: Reqs[]
  releaseDate?: string
  storeUrl?: string
  changelog?: string
  genres?: string[]
  background?: string
  cover?: string
  score?: string
  platforms?: InstallPlatform[]
  screenshots?: GameScreenshot[]
  steamDrm?: SteamDrmInfo
}

export interface GameScreenshot {
  full: string
  thumbnail?: string
}

export type GameConfigVersion = 'auto' | 'v0' | 'v0.1'

export type GOGAchievement = {
  achievement_id: string
  achievement_key: string
  visible: boolean
  name: string
  description: string
  image_url_unlocked: string
  image_url_locked: string
  rarity: number
  date_unlocked: string | null
  rarity_level_description: string
  rarity_level_slug: string
}

export type GameAchievement = GOGAchievement

export interface GameInfo {
  runner: Runner
  store_url?: string
  app_name: string
  art_cover: string
  art_logo?: string
  art_background?: string
  art_icon?: string
  art_square: string
  cloud_save_enabled?: boolean
  developer?: string
  extra?: ExtraInfo
  folder_name?: string
  install: Partial<InstalledInfo>
  installable?: boolean
  is_installed: boolean
  namespace?: string
  // NOTE: This is the save folder without any variables filled in...
  save_folder?: string
  // ...and this is the folder with them filled in
  save_path?: string
  gog_save_location?: GOGCloudSavesLocation[]
  title: string
  canRunOffline: boolean
  thirdPartyManagedApp?: string
  isEAManaged?: boolean
  isUbisoftManaged?: boolean
  is_mac_native?: boolean
  is_linux_native?: boolean
  availablePlatforms?: InstallPlatform[]
  // True for Steam games that come from a Steam Family member's library
  isFamilyShare?: boolean
  itchio_source?: ItchioGameSource
  itchio_status?: ItchioGameStatus
  itchio_classification?: ItchioGameClassification
  // Steam game pulled from the store
  storeStatus?: 'removed' | 'delisted'
  // Steam licence, not in GetOwnedGames
  licenseOnly?: boolean
  browserUrl?: string
  description?: string
  //used for store release versions. if remote !== local, then update
  version?: string
  dlcList?: GameMetadataInner[]
  customUserAgent?: string
  launchFullScreen?: boolean
  /** Id of the Add Game preset this entry was created from, if any. */
  presetId?: string
  /** Launcher preset this game was discovered from. */
  sourcePresetId?: string
  /** Store-specific id (e.g. Ubisoft game id) for scanned games. */
  storeGameId?: string
  /** Protocol URL used to launch a game through its store client. */
  launchUrl?: string
  overrides?: {
    title?: string
    art_cover?: string
    art_square?: string
  }
}

export type HDRMode = 'auto' | 'force' | 'off'
export type NVAPIMode = 'auto' | 'off' | 'force'

export interface GameSettings {
  autoInstallDxvk: boolean
  autoInstallVkd3d: boolean
  autoInstallDxvkNvapi: boolean
  autoSyncSaves: boolean
  battlEyeRuntime: boolean
  DXVKFpsCap: string //Entered as string but used as number
  eacRuntime: boolean
  enableDXVKFpsLimit: boolean
  enableEsync: boolean
  enableFSR: boolean
  enableMsync: boolean
  enableFsync: boolean
  enableWineWayland: boolean
  /** @deprecated use hdrMode */
  enableHDR: boolean
  hdrMode?: HDRMode
  nvapiMode?: NVAPIMode
  disableNTSync?: boolean
  fsr4Upgrade?: boolean
  dlssUpgrade?: boolean
  useOptiScaler?: boolean
  umuGameId?: string
  disableProtonFixes?: boolean
  enableWoW64: boolean
  gamescope: GameScopeSettings
  enviromentOptions: EnviromentVariable[]
  ignoreGameUpdates: boolean
  language: string
  launcherArgs: string
  lastUsedLaunchOption?: LaunchOption
  maxSharpness?: number
  nvidiaPrime: boolean
  offlineMode: boolean
  otherOptions?: string //deprecated
  preferSystemLibs: boolean
  showFps: boolean
  showMangohud: boolean
  targetExe: string
  useGameMode: boolean
  steamRuntime: SteamRuntimeName | false
  // Steam games: Aurelia's runtime container
  aureliaLinuxRuntime?: SteamLinuxRuntimeChoice
  // Steam games: custom compatdata folder
  steamPrefix?: string
  wineCrossoverBottle: string
  winePrefix: string
  wineVersion: WineInstallation
  wrapperOptions: WrapperVariable[]
  savesPath: string
  savesPathFingerprint?: string
  savePathIsCustom?: boolean
  gogSaves?: GOGCloudSavesLocation[]
  beforeLaunchScriptPath: string
  afterLaunchScriptPath: string
  disableUMU: boolean
  verboseLogs: boolean
  advertiseAvxForRosetta: boolean
}

export type Status =
  | 'installing'
  | 'importing'
  | 'updating'
  | 'launching'
  | 'playing'
  | 'uninstalling'
  | 'repairing'
  | 'done'
  | 'canceled'
  | 'moving'
  | 'queued'
  | 'error'
  | 'syncing-saves'
  | 'notAvailable'
  | 'notSupportedGame'
  | 'notInstalled'
  | 'installed'
  | 'redist'
  | 'extracting'
  | 'winetricks'

export interface GameStatus {
  appName: string
  progress?: InstallProgress
  folder?: string
  context?: string // Additional context e.g current step
  runner?: Runner
  status: Status
}

export type GlobalConfigVersion = 'auto' | 'v0'
export interface InstallProgress {
  bytes?: number
  eta: string
  folder?: string
  percent?: number
  downSpeed?: number
  diskSpeed?: number
  file?: string
}
export interface InstalledInfo {
  manifest?: {
    disk_size: number
    download_size: number
    app_name: string
    languages: string[]
    versionEtag: string
    dependencies: string[]
    perLangSize: {
      [key: string]: {
        download_size: number
        disk_size: number
      }
    }
  }
  executable: string
  install_path: string
  install_size: string
  install_size_bytes?: number
  is_dlc: boolean
  isDosbox?: boolean
  dosboxConf?: string[]
  version: string
  platform: InstallPlatform
  appName?: string
  installedWithDLCs?: boolean // OLD DLC boolean (all dlcs installed)
  installedDLCs?: string[] // New installed GOG DLCs array
  language?: string // For GOG games
  versionEtag?: string // Checksum for checking GOG updates
  buildId?: string // For verifing and version pinning of GOG games
  branch?: string // GOG beta channels
  // Whether to skip update check for this title (currently only used for GOG as it is the only platform actively supporting version rollback)
  pinnedVersion?: boolean
  cyberpunk?: {
    // Cyberpunk compatibility options
    modsEnabled: boolean
    modsToLoad: string[] // If this is empty redmod will load mods in alphabetic order
  }
}

export interface Reqs {
  minimum: string
  recommended: string
  title: string
}

export type SyncType = 'Download' | 'Upload' | 'Force download' | 'Force upload'

export type CloudSyncState =
  | 'ok'
  | 'conflicts'
  | 'incomplete'
  | 'failed'
  | 'unknown'

export type CloudSyncReason =
  | 'no-path'
  | 'offline'
  | 'lock'
  | 'unresolved-vars'
  | 'conflict'
  | 'not-supported'
  | 'provider-error'

export interface CloudSyncCounts {
  local?: number
  cloud?: number
  deletedLocal?: number
  deletedCloud?: number
}

export interface CloudSyncResult {
  appName: string
  runner: Runner
  state: CloudSyncState
  action?: 'upload' | 'download' | 'none'
  reason?: CloudSyncReason
  remoteDate?: string
  localDate?: string
  counts?: CloudSyncCounts
  output: string
}

export interface DetectSavePathsResult {
  paths: string | GOGCloudSavesLocation[]
  updated: boolean
  cancelled?: boolean
}

export interface SaveBackupEntry {
  id: string
  createdAt: string
  location: string
  changed: number
  deleted: number
  isCurrent?: boolean
}

export type UserInfo = {
  account_id: string
  displayName: string
  user: string
}
export interface WineInstallation {
  bin: string
  name: string
  type: 'wine' | 'proton' | 'crossover' | 'toolkit'
  lib?: string
  lib32?: string
  wineserver?: string
}

export interface InstallArgs {
  path: string
  platformToInstall: InstallPlatform
  installDlcs?: Array<string>
  // DLCs left out, Steam only
  skippedDlcs?: Array<string>
  sdlList?: string[]
  installLanguage?: string
  branch?: string
  build?: string
  dependencies?: string[]
  zoomFileIds?: string[]
}

export interface InstallParams extends InstallArgs {
  appName: string
  gameInfo: GameInfo
  runner: Runner
  size?: string
  sizeBytes?: number
}

export interface UpdateParams {
  appName: string
  runner: Runner
  gameInfo: GameInfo
  installDlcs?: Array<string>
  installLanguage?: string
  build?: string
  branch?: string
}

export interface GOGLoginData {
  expires_in: number
  access_token: string
  refresh_token: string
  user_id: string
  loginTime: number
  error?: boolean
}

export interface GOGImportData {
  // "appName": "1441974651", "buildId": "55136646198962890", "title": "Prison Architect", "tasks": [{"category": "launcher", "isPrimary": true, "languages": ["en-US"], "name": "Prison Architect", "osBitness": ["64"], "path": "Launcher/dowser.exe", "type": "FileTask"}, {"category": "game", "isHidden": true, "languages": ["en-US"], "name": "Prison Architect - launcher process Prison Architect64_exe", "osBitness": ["64"], "path": "Prison Architect64.exe", "type": "FileTask"}, {"category": "document", "languages": ["en-US"], "link": "http://www.gog.com/support/prison_architect", "name": "Support", "type": "URLTask"}, {"category": "other", "languages": ["en-US"], "link": "http://www.gog.com/forum/prison_architect/prison_break_escape_map_megathread/post1", "name": "Escape Map Megathread", "type": "URLTask"}], "installedLanguage": "en-US"}
  appName: string
  buildId: string
  title: string
  tasks: Array<{
    category: string
    isPrimary?: boolean
    languages?: Array<string>
    arguments?: Array<string> | string
    path: string
    name: string
    type: string
  }>
  installedLanguage: string
  platform: GogInstallPlatform
  versionName: string
  dlcs: string[]
}

export interface LaunchPreperationResult {
  success: boolean
  failureReason?: string
  rpcClient?: RpcClient
  mangoHudCommand?: string[]
  gameModeBin?: string
  gameScopeCommand?: string[]
  steamRuntime?: string[]
  offlineMode?: boolean
}

export interface RpcClient {
  destroy(): void
}

export type OutputStream = 'stdout' | 'stderr'

export interface CallRunnerOptions {
  logMessagePrefix?: string
  logWriters?: LogWriter[]
  logSanitizer?: (line: string) => string
  env?: Record<string, string> | NodeJS.ProcessEnv
  wrappers?: string[]
  onOutput?: (
    output: string,
    child: ChildProcess,
    stream?: OutputStream
  ) => void
  abortId?: string
  cwd?: string
  waitForChildProcesses?: boolean
  // Keep all of stdout, untrimmed
  fullOutput?: boolean
}

export interface EnviromentVariable {
  key: string
  value: string
}

export interface WrapperVariable {
  exe: string
  args: string
}

export interface WrapperEnv {
  appName: string
  appRunner: Runner
}

type AntiCheat =
  | 'Arbiter'
  | 'BattlEye'
  | 'Denuvo Anti-Cheat'
  | 'Easy Anti-Cheat'
  | 'EQU8'
  | 'FACEIT'
  | 'FairFight'
  | 'Mail.ru Anti-Cheat'
  | 'miHoYo Protect'
  | 'miHoYo Protect 2'
  | 'NEAC Protect'
  | 'Nexon Game Security'
  | 'nProtect GameGuard'
  | 'PunkBuster'
  | 'RICOCHET'
  | 'Sabreclaw'
  | 'Treyarch Anti-Cheat'
  | 'UNCHEATER'
  | 'Unknown (Custom)'
  | 'VAC'
  | 'Vanguard'
  | 'Warden'
  | 'XIGNCODE3'
  | 'Zakynthos'

export interface AntiCheatInfo {
  status: 'Broken' | 'Denied' | 'Working' | 'Running' | 'Supported'
  anticheats: AntiCheat[]
  notes: string[]
  native: boolean
  storeIds: {
    epic?: {
      namespace: string
      slug: string
    }
    steam?: string
  }
  reference: string
  updates: AntiCheatReference[]
}

interface AntiCheatReference {
  name: string
  date: string
  reference: string
}

export interface Runtime {
  id: number
  name: string
  created_at: string
  architecture: string
  url: string
}

export type RuntimeName = 'eac_runtime' | 'battleye_runtime' | 'umu'

export type RecentGame = {
  appName: string
  title: string
  /** Store the game came from. */
  runner?: Runner
}

export type HiddenGame = RecentGame

export type FavouriteGame = HiddenGame

export type RefreshOptions = {
  checkForUpdates?: boolean
  fullRefresh?: boolean
  library?: Runner | 'all'
  runInBackground?: boolean
}

export interface WineVersionInfo extends VersionInfo {
  isInstalled: boolean
  hasUpdate: boolean
  installDir: string
}

/**
 * Actions that can be bound to a different physical button in
 * Settings → Gamepad. Directions (d-pad/sticks) come from axes/buttons that
 * are already conventional and are not remappable.
 */
export type RemappableGamepadAction =
  | 'mainAction'
  | 'back'
  | 'altAction'
  | 'rightClick'
  | 'prevPage'
  | 'nextPage'
  | 'prevTab'
  | 'nextTab'
  | 'enter'
  | 'guide'

export type GamepadActionStatus = Record<
  ValidGamepadAction,
  {
    // handles basic repeat delay
    triggeredAt: { [key: number]: number }
    repeatDelay: false | number
    // for initial post activation delay
    activationDelay?: false | number
    hasRepeated?: boolean
  }
>

export type ValidGamepadAction = GamepadActionArgs['action']

export type GamepadActionArgs =
  | GamepadActionArgsWithMetadata
  | GamepadActionArgsWithoutMetadata

interface GamepadActionArgsWithMetadata {
  action: 'rightClick'
  metadata: {
    elementTag: string
    x: number
    y: number
  }
}

interface GamepadActionArgsWithoutMetadata {
  action:
    | 'padUp'
    | 'padDown'
    | 'padLeft'
    | 'padRight'
    | 'leftStickUp'
    | 'leftStickDown'
    | 'leftStickLeft'
    | 'leftStickRight'
    | 'rightStickUp'
    | 'rightStickDown'
    | 'rightStickLeft'
    | 'rightStickRight'
    | 'prevTab'
    | 'nextTab'
    | 'mainAction'
    | 'back'
    | 'altAction'
    | 'prevPage'
    | 'nextPage'
    | 'esc'
    | 'tab'
    | 'shiftTab'
    | 'keyboardClick'
    | 'enter'
    | 'guide'
  metadata?: undefined
}

export type InstallPlatform =
  | LegendaryInstallPlatform
  | GogInstallPlatform
  | NileInstallPlatform
  | ZoomInstallPlatform
  | 'Browser'

export type ConnectivityStatus = 'offline' | 'check-online' | 'online'

export interface Tools {
  exe?: string
  tool: string
  appName: string
  runner: Runner
}

export interface Tool {
  name: string
  url: string
  os: string
  strip?: number
}

export type DMStatus = 'done' | 'error' | 'abort' | 'paused'
export interface DMQueueElement {
  type: 'update' | 'install'
  params: InstallParams
  addToQueueTime: number
  startTime: number
  endTime: number
  status?: DMStatus
  /** Set while a paused game waits. */
  pausedAt?: number
}

type ProtonVerb =
  | 'run'
  | 'waitforexitandrun'
  | 'runinprefix'
  | 'destroyprefix'
  | 'getcompatpath'
  | 'getnativepath'

export type WineCommandArgs = {
  commandParts: string[]
  wait?: boolean
  protonVerb?: ProtonVerb
  gameSettings?: GameSettings
  gameInstallPath?: string
  installFolderName?: string
  options?: CallRunnerOptions
  startFolder?: string
  skipPrefixCheckIKnowWhatImDoing?: boolean
  ignoreLogging?: boolean
  logToApp?: { appName: string; runner: Runner }
}

export interface SaveSyncArgs {
  arg: string | undefined
  path: string
  appName: string
  runner: Runner
}

export interface RunWineCommandArgs {
  appName: string
  runner: Runner
  commandParts: string[]
}

export interface ImportGameArgs {
  appName: string
  path: string
  runner: Runner
  platform: InstallPlatform
  winePrefix?: string
  wineVersion?: WineInstallation
  wineCrossoverBottle?: string
}

export interface MoveGameArgs {
  appName: string
  path: string
  runner: Runner
  /** Steam only: close a running Steam for the move and start it again after. */
  restartSteam?: boolean
  /** Steam only: which copy to keep when the destination has one too. */
  unify?: MoveUnify
}

/** `destination`: delete the copy being moved. `source`: replace the other one. */
export type MoveUnify = 'destination' | 'source'

/** Steam move result for the frontend. */
export interface MoveGameOutcome {
  /** Already installed at the destination. */
  duplicate?: boolean
  /** Notes from a finished move. */
  warnings?: string[]
}

export interface DiskSpaceData {
  free: number
  diskSize: number
  message: string
  validPath: boolean
  validFlatpakPath: boolean
}

export interface ToolArgs {
  appName: string
  action: 'backup' | 'restore'
}

export type StatusPromise = Promise<{
  status: 'done' | 'error' | 'abort'
  error?: string
}>

export interface GameScoreInfo {
  score: string
  urlid: string
}

/**
 * Critic scores resolved from third-party providers (Metacritic, OpenCritic),
 * independently of PCGamingWiki.
 */
export interface GameScores {
  metacritic?: GameScoreInfo
  opencritic?: GameScoreInfo
}
export interface PCGamingWikiInfo {
  steamID: string
  howLongToBeatID: string
  metacritic: GameScoreInfo
  opencritic: GameScoreInfo
  igdb: GameScoreInfo
  direct3DVersions: string[]
  genres: string[]
  releaseDate: string[]
  cover?: string
}

export interface AppleGamingWikiInfo {
  crossoverRating: string
  wineRating: string
  crossoverLink: string
}

export interface GamesDBInfo {
  steamID: string
}

export interface ProtonDBCompatibilityInfo {
  level: string
}

export interface SteamDeckComp {
  category: number
}

export interface SteamInfo {
  compatibilityLevel: string | null
  steamDeckCatagory: number | null
}

export interface WikiInfo {
  pcgamingwiki: PCGamingWikiInfo | null
  applegamingwiki: AppleGamingWikiInfo | null
  howlongtobeat: HeroicHowLongToBeatEntry | null
  gamesdb: GamesDBInfo | null
  steamInfo: SteamInfo | null
  umuId: string | null
  scores?: GameScores
}

/**
 * Defines from where the version comes
 */
export type Type =
  | 'Wine-GE'
  | 'GE-Proton'
  | 'Proton'
  | 'Wine-Lutris'
  | 'Wine-Kron4ek'
  | 'Wine-Crossover'
  | 'Wine-Staging-macOS'
  | 'Game-Porting-Toolkit'
  | 'Proton-CachyOS'

/**
 * Interface contains information about a version
 * - version
 * - type (wine, proton, lutris, ge ...)
 * - date
 * - download link
 * - checksum link
 * - size (download and disk)
 */
export interface VersionInfo {
  version: string
  type: Type
  date: string
  download: string
  downsize: number
  disksize: number
  checksum: string
  release_notes_link: string
}

/**
 * Enum for the supported repositorys
 */
export enum Repositorys {
  PROTONGE,
  PROTON,
  WINELUTRIS,
  WINECROSSOVER,
  WINESTAGINGMACOS,
  GPTK,
  PROTONCACHYOS
}

export type WineManagerStatus =
  | { status: 'idle' | 'unzipping' }
  | { status: 'downloading'; percentage: number; avgSpeed: number; eta: string }

export interface WineManagerUISettings {
  value: string
  type: Type
}

export type DownloadManagerState = 'idle' | 'running' | 'paused' | 'stopped'

export interface WindowProps extends Electron.Rectangle {
  maximized: boolean
  frame?: boolean
  titleBarStyle?: 'default' | 'hidden' | 'hiddenInset'
  titleBarOverlay?: TitleBarOverlay | boolean
}

interface GameScopeSettings {
  enableUpscaling: boolean
  enableLimiter: boolean
  enableForceGrabCursor: boolean
  enableHDR?: boolean
  enableAdaptiveSync?: boolean
  windowType: string
  gameWidth: string
  gameHeight: string
  upscaleWidth: string
  upscaleHeight: string
  upscaleMethod: string
  fpsLimiter: string
  fpsLimiterNoFocus: string
  additionalOptions: string
}

export type InstallInfo =
  | LegendaryInstallInfo
  | GogInstallInfo
  | NileInstallInfo
  | ZoomInstalledInfo
  | ZoomInstallInfo
  | ItchioInstallInfo
  | SteamInstallInfo

export interface KnownFixesInfo {
  title: string
  notes?: Record<string, string>
  winetricks?: string[]
  runInPrefix?: string[]
  envVariables?: Record<string, string | boolean | number>
  wikiLink?: string
}

export interface KnownFixesFile {
  amazon: Record<string, KnownFixesInfo>
  epic: Record<string, KnownFixesInfo>
  gog: Record<string, KnownFixesInfo>
  itchio?: Record<string, KnownFixesInfo>
  zoom: Record<string, KnownFixesInfo>
  // Not published upstream yet
  steam?: Record<string, KnownFixesInfo>
  'humble-bundle'?: Record<string, KnownFixesInfo>
}

export interface UploadedLogData {
  // Descriptive name of the log file (e.g. "Game log of ...")
  name: string
  // Token to modify the file (used to delete the log file on the server)
  token: string
  // Time the log file was uploaded (used to know whether it expired)
  uploadedAt: number
}

export interface ControllerBattery {
  /** sysfs node name, e.g. `ps-controller-battery` */
  name: string
  capacity: number
  status: string
}

export interface RunnerCommandStub {
  commandParts: string[]
  response?: Promise<ExecResult>
  stdout?: string
  stderr?: string
}

export interface SGDBGrid {
  id: number
  url: string
  thumb: string
}

export interface SGDBGame {
  id: number
  name: string
}

/**
 * Content categories from SteamGridDB
 * @see https://www.steamgriddb.com/api/v2#tag/GRIDS/operation/getGridsByGameId
 */
export const sgdbContentFilters = ['nsfw', 'humor', 'epilepsy'] as const

export type SGDBContentFilter = (typeof sgdbContentFilters)[number]

export type ReleasesInfo = Record<
  | 'ge-proton'
  | 'wine-ge'
  | 'game-porting-toolkit'
  | 'proton-cachyos'
  | 'wine-staging'
  | 'wine-crossover'
  | 'dxvk'
  | 'dxvk-mac'
  | 'dxmt'
  | 'vkd3d',
  {
    tag: string
    published_at: string
  }
> & {
  anticheatFiles: {
    shaMac: string
    shaLinux: string
  }
  knownFixesSha: string
}
