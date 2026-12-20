import SteamGame from '../games'
import { GameInfo } from 'common/types'
import {
  prepareLaunch,
  setupProtonSettingsEnvVars,
  setupWrappers
} from 'backend/launcher'
import {
  disableAureliaCloudSync,
  makeAureliaPlatformInstallHandler,
  makeAureliaProgressHandler,
  parseAureliaJson,
  runAurelia
} from '../aurelia'

const mockGetGameInfo = jest.fn<GameInfo | undefined, [string]>()
const mockRunRunnerCommand = jest.fn()
const mockGetSettings = jest.fn()

jest.mock('electron', () => ({ dialog: { showMessageBox: jest.fn() } }))
jest.mock('i18next', () => ({ t: (key: string) => key }))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  logDebug: jest.fn(),
  createGameLogWriter: jest.fn(),
  LogPrefix: { Steam: 'Steam', Backend: 'Backend', Gog: 'Gog' }
}))
jest.mock('backend/utils', () => ({
  sendGameStatusUpdate: jest.fn(),
  removeQuoteIfNecessary: (value: string) => value,
  shutdownWine: jest.fn(),
  sendProgressUpdate: jest.fn()
}))
jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('backend/constants/environment', () => ({
  isLinux: true,
  isMac: false,
  isWindows: false
}))
jest.mock('backend/constants/paths', () => ({
  userHome: '/home/u',
  gamesConfigPath: '/tmp/config',
  appFolder: '/tmp/heroic'
}))
jest.mock('backend/online_monitor', () => ({ isOnline: () => false }))
jest.mock('backend/launcher', () => ({
  launchCleanup: jest.fn(),
  prepareLaunch: jest.fn(async () => ({
    success: true,
    rpcClient: undefined,
    mangoHudCommand: [],
    gameModeBin: undefined,
    gameScopeCommand: []
  })),
  prepareWineLaunch: jest.fn(),
  runWineCommand: jest.fn(),
  setupProtonSettingsEnvVars: jest.fn(() => ({})),
  setupWrappers: jest.fn(() => []),
  setupWrapperEnvVars: jest.fn(() => ({}))
}))
jest.mock('backend/dialog/dialog', () => ({
  showDialogBoxModalAuto: jest.fn()
}))
jest.mock('backend/config', () => ({
  GlobalConfig: {
    get: () => ({ getSettings: () => ({}) })
  }
}))
jest.mock('../../../game_config', () => ({
  GameConfig: {
    get: () => ({ config: mockGetSettings() })
  }
}))
jest.mock('../../../shortcuts/shortcuts/shortcuts', () => ({
  addShortcuts: jest.fn(),
  removeShortcuts: jest.fn()
}))
jest.mock('../..', () => ({
  libraryManagerMap: {
    steam: {
      getGameInfo: (appName: string) => mockGetGameInfo(appName),
      runRunnerCommand: (...args: unknown[]) => mockRunRunnerCommand(...args),
      refresh: jest.fn(async () => ({ stdout: '', stderr: '' }))
    }
  }
}))
jest.mock('../electronStores', () => ({
  configStore: {
    get: (_key: string, fallback: unknown) => fallback
  },
  extraInfoStore: {
    get: jest.fn(),
    set: jest.fn(),
    delete: jest.fn()
  }
}))
jest.mock('../backlog', () => ({ getSteamBacklogEntry: jest.fn() }))
jest.mock('../cloud_sync_status', () => ({
  getCloudSyncStatus: jest.fn(),
  markCloudSyncing: jest.fn(),
  recordCloudSyncError: jest.fn(),
  recordCloudSyncResult: jest.fn()
}))
jest.mock('../aurelia', () => ({
  aureliaPinsPlatform: jest.fn(async () => false),
  getSteamPlatformSwitchInstall: jest.fn(),
  aureliaSupportsLaunchOption: jest.fn(async () => false),
  disableAureliaCloudSync: jest.fn(async () => 'off'),
  getSteamRuntimeStatus: jest.fn(async () => ({})),
  runAurelia: jest.fn(async () => ({ targets: [] })),
  runAureliaCommand: jest.fn(),
  fetchAureliaInfo: jest.fn(),
  parseAureliaJson: jest.fn(() => ({})),
  makeAureliaProgressHandler: jest.fn(() => jest.fn()),
  makeAureliaPlatformInstallHandler: jest.fn(() => jest.fn()),
  AureliaError: class extends Error {}
}))
jest.mock('../linux_runtime', () => ({
  applySteamLinuxRuntime: jest.fn()
}))
jest.mock('../utils', () => ({
  aureliaPlatform: jest.fn(),
  describeError: String,
  isSteamSupported: () => true,
  steamCall: <T>(task: () => Promise<T>) => task(),
  toSteamLibraryRoot: jest.fn(),
  STEAM_UNSUPPORTED: 'Steam support is not available',
  isSteamRunningError: () => false,
  reportSteamRunning: jest.fn(),
  steamRunningMessage: () => '',
  pickLaunchTarget: jest.fn(),
  withoutPlatformFlag: (flags: string[]) => flags
}))
jest.mock('../store_info', () => ({
  buildReqs: jest.fn(),
  stripSteamMarkup: jest.fn(),
  toInstallPlatforms: jest.fn()
}))
jest.mock('../store_screenshots', () => ({ fetchSteamScreenshots: jest.fn() }))
jest.mock('../languages', () => ({
  dryRunLanguages: jest.fn(),
  installLanguageArgs: jest.fn(),
  isSteamLanguageName: jest.fn(),
  toSteamApiLanguage: jest.fn()
}))
jest.mock('../install_dlcs', () => ({ dlcSelectionArgs: jest.fn() }))
jest.mock('../drm', () => ({ detectSteamDrm: jest.fn() }))
jest.mock('../steam_wine_runner', () => ({
  cancelSteamWineStop: jest.fn(),
  ensureSteamWineRunner: jest.fn(),
  scheduleSteamWineStop: jest.fn()
}))
jest.mock('../sync_args', () => ({ syncDirectionFromArg: jest.fn() }))
jest.mock('../offline_presence', () => ({
  enterOfflinePresence: jest.fn(),
  leaveOfflinePresence: jest.fn()
}))

const makeLogWriter = () =>
  ({
    logInfo: jest.fn(),
    logWarning: jest.fn(),
    logError: jest.fn(),
    logDebug: jest.fn()
  }) as never

const uninstalledGame = {
  app_name: '244210',
  title: 'Assetto Corsa',
  runner: 'steam',
  is_installed: false,
  is_linux_native: true,
  install: {},
  art_cover: '',
  art_square: '',
  canRunOffline: false
} as GameInfo

const baseSettings = {
  autoSyncSaves: false,
  offlineMode: false,
  enviromentOptions: [],
  launcherArgs: '',
  wineVersion: { bin: '/usr/bin/wine', name: 'Wine', type: 'wine' }
}

describe('SteamGame.launch for games missing from the installed registry', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetGameInfo.mockReturnValue(uninstalledGame)
    mockRunRunnerCommand.mockResolvedValue({ stdout: '', stderr: '' })
    jest.mocked(prepareLaunch).mockResolvedValue({
      success: true,
      rpcClient: undefined,
      mangoHudCommand: [],
      gameModeBin: undefined,
      gameScopeCommand: []
    } as never)
    jest.mocked(setupWrappers).mockReturnValue([])
    jest.mocked(setupProtonSettingsEnvVars).mockReturnValue({})
    jest.mocked(disableAureliaCloudSync).mockResolvedValue('off' as never)
    jest.mocked(runAurelia).mockResolvedValue({ targets: [] } as never)
    jest.mocked(parseAureliaJson).mockReturnValue({} as never)
    jest.mocked(makeAureliaProgressHandler).mockReturnValue(jest.fn())
    jest.mocked(makeAureliaPlatformInstallHandler).mockReturnValue(jest.fn())
  })

  it('launches with a user-configured Steam prefix', async () => {
    mockGetSettings.mockReturnValue({
      ...baseSettings,
      steamPrefix: '/steam/steamapps/compatdata/244210'
    })

    const result = await new SteamGame('244210').launch(makeLogWriter())

    expect(result).toBe(true)
    expect(mockRunRunnerCommand).toHaveBeenCalledWith(
      ['play', '244210', '--json'],
      expect.objectContaining({ abortId: '244210' })
    )
  })

  it('launches with a user-configured executable', async () => {
    mockGetSettings.mockReturnValue({
      ...baseSettings,
      targetExe: '/games/Assetto/AssettoCorsa.exe'
    })

    const result = await new SteamGame('244210').launch(makeLogWriter())

    expect(result).toBe(true)
    expect(mockRunRunnerCommand).toHaveBeenCalled()
  })

  it('refuses to launch without a user-configured prefix or executable', async () => {
    mockGetSettings.mockReturnValue(baseSettings)

    const result = await new SteamGame('244210').launch(makeLogWriter())

    expect(result).toBe(false)
    expect(mockRunRunnerCommand).not.toHaveBeenCalled()
  })
})
