import {
  AppSettings,
  GameInfo,
  GameStatus,
  Runner,
  ConnectivityStatus,
  DialogType,
  ButtonOptions,
  LibraryTopSectionOptions,
  DMQueueElement,
  DownloadManagerState,
  ExperimentalFeatures,
  GameSettings,
  WikiInfo,
  ExtraInfo,
  Status,
  InstallInfo
} from 'common/types'
import { NileLoginData, NileRegisterData } from 'common/types/nile'
import {
  ItchioLoginData,
  ItchioOAuthCodeData,
  ItchioOAuthLoginData,
  ItchioRegisterData
} from 'common/types/itchio'
import { SteamAccount, SteamLoginData } from 'common/types/steam'

export type Category =
  | 'all'
  | 'legendary'
  | 'gog'
  | 'sideload'
  | 'nile'
  | 'zoom'
  | 'itchio'
  | 'steam'
  | 'humble-bundle'

export interface ContextType {
  error: boolean
  gameUpdates: string[]
  isRTL: boolean
  isFullscreen: boolean
  isFrameless: boolean
  language: string
  setLanguage: (newLanguage: string) => void
  libraryStatus: GameStatus[]
  libraryTopSection: string
  handleLibraryTopSection: (value: LibraryTopSectionOptions) => void
  platform: NodeJS.Platform | 'unknown'
  isIntelMac: boolean
  isLinuxArm: boolean
  refresh: (library: Runner, checkUpdates?: boolean) => Promise<void>
  refreshLibrary: (options: RefreshOptions) => Promise<void>
  refreshing: boolean
  refreshingInTheBackground: boolean
  hiddenGames: {
    list: HiddenGame[]
    // Unhidden games hidden by default
    shown: HiddenGame[]
    add: (appNameToHide: string, appTitle: string) => void
    remove: (appNameToUnhide: string, appTitle?: string) => void
  }
  favouriteGames: {
    list: HiddenGame[]
    add: (appNameToAdd: string, appTitle: string) => void
    remove: (appNameToRemove: string) => void
  }
  customCategories: {
    list: Record<string, string[]>
    listCategories: () => string[]
    addToGame: (category: string, appName: string) => void
    removeFromGame: (category: string, appName: string) => void
    addCategory: (newCategory: string) => void
    removeCategory: (category: string) => void
    renameCategory: (oldName: string, newName: string) => void
  }
  currentCustomCategories: string[]
  setCurrentCustomCategories: (newCustomCategories: string[]) => void
  theme: string
  setTheme: (themeName: string) => void
  zoomPercent: number
  setZoomPercent: (newZoomPercent: number) => void
  epic: {
    library: GameInfo[]
    username?: string
    login: (sid: string) => Promise<string>
    logout: () => Promise<void>
  }
  gog: {
    library: GameInfo[]
    username?: string
    login: (token: string) => Promise<string>
    logout: () => Promise<void>
  }
  amazon: {
    library: GameInfo[]
    user_id?: string
    username?: string
    getLoginData: () => Promise<NileLoginData>
    login: (data: NileRegisterData) => Promise<string>
    logout: () => Promise<void>
  }
  zoom: {
    library: GameInfo[]
    username?: string
    login: (url: string) => Promise<string>
    logout: () => Promise<void>
    enabled: boolean
  }
  itchio: {
    library: GameInfo[]
    username?: string
    getLoginData: () => Promise<ItchioLoginData>
    getOAuthUrl: () => Promise<ItchioOAuthLoginData>
    login: (data: ItchioRegisterData) => Promise<string>
    loginWithOAuthCode: (data: ItchioOAuthCodeData) => Promise<string>
    logout: () => Promise<void>
  }
  steam: {
    library: GameInfo[]
    username?: string
    login: (
      credentials: SteamLoginData,
      onAuthenticated?: () => void
    ) => Promise<{ status: 'done' | 'error'; error?: string }>
    loginQr: (
      onAuthenticated?: () => void
    ) => Promise<{ status: 'done' | 'error'; error?: string }>
    logout: () => Promise<void>
    enabled: boolean
    users: SteamAccount[]
    logoutUser: (steamId: string) => void
  }
  humbleBundle: {
    library: GameInfo[]
    email?: string
    login: () => Promise<string>
    logout: () => Promise<void>
  }
  installingEpicGame: boolean
  allTilesInColor: boolean
  setAllTilesInColor: (value: boolean) => void
  titlesAlwaysVisible: boolean
  setTitlesAlwaysVisible: (value: boolean) => void
  setSideBarCollapsed: (value: boolean) => void
  sidebarCollapsed: boolean
  activeController: string
  connectivity: { status: ConnectivityStatus; retryIn: number }
  setSecondaryFontFamily: (newFontFamily: string, saveToFile?: boolean) => void
  setPrimaryFontFamily: (newFontFamily: string, saveToFile?: boolean) => void
  dialogModalOptions: DialogModalOptions
  showDialogModal: (options: DialogModalOptions) => void
  showResetDialog: () => void
  externalLinkDialogOptions: ExternalLinkDialogOptions
  handleExternalLinkDialog: (options: ExternalLinkDialogOptions) => void
  sideloadedLibrary: GameInfo[]
  hideChangelogsOnStartup: boolean
  setHideChangelogsOnStartup: (value: boolean) => void
  disableDiscounts: boolean
  setDisableDiscounts: (value: boolean) => void
  disableGOGAffiliate: boolean
  setDisableGOGAffiliate: (value: boolean) => void
  disableHumbleAffiliate: boolean
  setDisableHumbleAffiliate: (value: boolean) => void
  lastChangelogShown: string | null
  setLastChangelogShown: (value: string) => void
  help: {
    items: { [key: string]: HelpItem }
    addHelpItem: (helpItemId: string, helpItem: HelpItem) => void
    removeHelpItem: (helpItemId: string) => void
  }
  experimentalFeatures: ExperimentalFeatures
  handleExperimentalFeatures: (newSetting: ExperimentalFeatures) => void
  disableDialogBackdropClose: boolean
  setDisableDialogBackdropClose: (value: boolean) => void
  disableAnimations: boolean
  setDisableAnimations: (value: boolean) => void
}

export type DialogModalOptions = {
  showDialog?: boolean
  title?: string
  message?: string | React.ReactElement
  buttons?: Array<ButtonOptions>
  buttonLayout?: 'inline' | 'stacked'
  type?: DialogType
  className?: string
  onClose?: () => void
  stopInstallAppName?: string
}

export interface ExternalLinkDialogOptions {
  showDialog: boolean
  linkCallback?: () => void
}

interface HiddenGame {
  appName: string
  title: string
}

export interface InstallProgress {
  bytes?: number
  eta: string
  folder?: string
  percent: number
}

type RefreshOptions = {
  checkForUpdates?: boolean
  fullRefresh?: boolean
  library?: Runner | 'all'
  runInBackground?: boolean
}

export type SyncType = 'Download' | 'Upload' | 'Force download' | 'Force upload'

declare global {
  interface Window {
    imageData: (
      src: string,
      canvas_width: number,
      canvas_height: number
    ) => Promise<string>
    setTheme: (themeClass: string) => Promise<string>
    isSteamDeck: boolean
    isSteamDeckGameMode: boolean
    isFlatpak: boolean
    flatpakRuntimeVersion?: string
    platform: NodeJS.Platform
    setCustomCSS: (cssString: string) => void
    isE2ETesting: boolean
  }

  interface WindowEventMap {
    'visible-cards': CustomEvent<{ appNames: string[] }>
    'controller-changed': CustomEvent<{ controllerId: string }>
    'steam-launch-target-changed': CustomEvent<{ appName: string }>
  }
}

export interface SettingsContextType {
  getSetting: <T extends keyof AppSettings>(
    key: T,
    fallback: NonNullable<AppSettings[T]>
  ) => NonNullable<AppSettings[T]>
  setSetting: <T extends keyof AppSettings>(
    key: T,
    value: AppSettings[T]
  ) => void
  config: Partial<AppSettings>
  isDefault: boolean
  appName: string
  runner?: Runner
  gameInfo?: GameInfo
  isMacNative: boolean
  isLinuxNative: boolean
}

export interface StoresFilters {
  legendary: boolean
  gog: boolean
  nile: boolean
  sideload: boolean
  zoom: boolean
  itchio: boolean
  steam: boolean
  'humble-bundle': boolean
}

export interface PlatformsFilters {
  win: boolean
  linux: boolean
  mac: boolean
  browser: boolean
}

export interface LibraryContextType {
  storesFilters: StoresFilters
  platformsFilters: PlatformsFilters
  filterText: string
  setStoresFilters: (filters: StoresFilters) => void
  setPlatformsFilters: (filters: PlatformsFilters) => void
  handleLayout: (value: string) => void
  handleSearch: (input: string) => void
  layout: string
  showHidden: boolean
  setShowHidden: (value: boolean) => void
  showFavourites: boolean
  setShowFavourites: (value: boolean) => void
  showInstalledOnly: boolean
  setShowInstalledOnly: (value: boolean) => void
  showNonAvailable: boolean
  setShowNonAvailable: (value: boolean) => void
  sortDescending: boolean
  setSortDescending: (value: boolean) => void
  sortInstalled: boolean
  setSortInstalled: (value: boolean) => void
  showSupportOfflineOnly: boolean
  setShowSupportOfflineOnly: (value: boolean) => void
  showThirdPartyManagedOnly: boolean
  setShowThirdPartyManagedOnly: (value: boolean) => void
  showFreeOnly: boolean
  setShowFreeOnly: (value: boolean) => void
  showBundlesOnly: boolean
  setShowBundlesOnly: (value: boolean) => void
  showItchioSoftwareOnly: boolean
  setShowItchioSoftwareOnly: (value: boolean) => void
  showUpdatesOnly: boolean
  setShowUpdatesOnly: (value: boolean) => void
  handleAddGameButtonClick: () => void
  handleDownloadAllExtraInfo: () => void
  showSteamOwnedOnly: boolean
  setShowSteamOwnedOnly: (value: boolean) => void
  setShowCategories: (value: boolean) => void
  showAlphabetFilter: boolean
  onToggleAlphabetFilter: () => void
  alphabetFilterLetter: string | null
  setAlphabetFilterLetter: (letter: string | null) => void
  gamesForAlphabetFilter: GameInfo[]
  sortBy: 'title' | 'releaseDate'
  setSortBy: (value: 'title' | 'releaseDate') => void
}

export interface GameContextType {
  appName: string
  runner: Runner
  gameInfo: GameInfo | null
  gameExtraInfo: ExtraInfo | null
  gameSettings: GameSettings | null
  gameInstallInfo: InstallInfo | null
  is: {
    installing: boolean
    importing: boolean
    installingWinetricksPackages: boolean
    installingRedist: boolean
    launching: boolean
    linux: boolean
    linuxNative: boolean
    mac: boolean
    macNative: boolean
    moving: boolean
    native: boolean
    notAvailable: boolean
    notInstallable: boolean
    notSupportedGame: boolean
    playing: boolean
    queued: boolean
    reparing: boolean
    sideloaded: boolean
    syncing: boolean
    uninstalling: boolean
    updating: boolean
    win: boolean
    notPlayableOffline: boolean
  }
  statusContext?: string
  status: Status | undefined
  wikiInfo: WikiInfo | null
}

export type DMQueue = {
  elements: DMQueueElement[]
  finished: DMQueueElement[]
  state: DownloadManagerState
}

export interface HelpItem {
  title: string
  content: JSX.Element
}
