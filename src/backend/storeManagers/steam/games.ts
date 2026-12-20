import { existsSync, mkdirSync, writeFileSync } from 'graceful-fs'
import { dirname, join, normalize } from 'path'
import { dialog } from 'electron'
import { t } from 'i18next'
import { split as splitArgs } from 'shlex'
import { GameConfig } from '../../game_config'
import {
  ExtraInfo,
  GameAchievement,
  GameInfo,
  GameSettings,
  ExecResult,
  InstallArgs,
  LaunchOption,
  MoveUnify,
  Status,
  CloudSyncResult,
  DMStatus
} from 'common/types'
import {
  logError,
  logInfo,
  logWarning,
  LogPrefix,
  createGameLogWriter
} from 'backend/logger'
import {
  addShortcuts as addShortcutsUtil,
  removeShortcuts as removeShortcutsUtil
} from '../../shortcuts/shortcuts/shortcuts'
import { Game, InstallResult, RemoveArgs } from 'common/types/game_manager'
import {
  sendGameStatusUpdate,
  removeQuoteIfNecessary,
  shutdownWine,
  sendProgressUpdate
} from 'backend/utils'
import { sendFrontendMessage } from 'backend/ipc'
import { isLinux, isMac } from 'backend/constants/environment'
import { libraryManagerMap } from '..'
import { isOnline } from 'backend/online_monitor'
import {
  launchCleanup,
  prepareLaunch,
  prepareWineLaunch,
  runWineCommand,
  setupProtonSettingsEnvVars,
  setupWrappers,
  setupWrapperEnvVars
} from 'backend/launcher'
import { showDialogBoxModalAuto } from 'backend/dialog/dialog'
import {
  aureliaPrefixArgs,
  buildAureliaLaunchOptions,
  parseSteamLaunchLine
} from './launch_options'
import { userHome } from 'backend/constants/paths'
import { syncDirectionFromArg } from './sync_args'
import { enterOfflinePresence, leaveOfflinePresence } from './offline_presence'
import { configStore, extraInfoStore } from './electronStores'
import { getSteamBacklogEntry } from './backlog'
import {
  getCloudSyncStatus,
  markCloudSyncing,
  recordCloudSyncError,
  recordCloudSyncResult
} from './cloud_sync_status'
import {
  aureliaPinsPlatform,
  getSteamPlatformSwitchInstall,
  aureliaSupportsLaunchOption,
  disableAureliaCloudSync,
  getSteamRuntimeStatus,
  runAurelia,
  runAureliaCommand,
  fetchAureliaInfo,
  parseAureliaJson,
  makeAureliaProgressHandler,
  makeAureliaPlatformInstallHandler,
  AureliaError
} from './aurelia'
import { applySteamLinuxRuntime } from './linux_runtime'
import {
  aureliaPlatform,
  describeError,
  isSteamSupported,
  steamCall,
  toSteamLibraryRoot,
  STEAM_UNSUPPORTED,
  isSteamRunningError,
  reportSteamRunning,
  steamRunningMessage,
  pickLaunchTarget,
  withoutPlatformFlag
} from './utils'
import { buildReqs, stripSteamMarkup, toInstallPlatforms } from './store_info'
import { fetchSteamScreenshots } from './store_screenshots'
import {
  installLanguageArgs,
  isSteamLanguageName,
  toSteamApiLanguage
} from './languages'
import { dlcSelectionArgs } from './install_dlcs'
import { GlobalConfig } from 'backend/config'
import type {
  AureliaAchievementsResponse,
  AureliaCloudConflict,
  AureliaCloudSyncResponse,
  AureliaLaunchOption,
  AureliaLaunchOptionsResponse,
  AureliaLaunchTarget,
  AureliaLaunchTargetsResponse,
  AureliaMoveResult
} from './aurelia_types'
import type {
  SteamCloudFile,
  SteamCloudSyncDirection,
  SteamCloudSyncStatus,
  SteamDrmInfo,
  SteamLaunchTargets,
  SteamPendingDlcChange
} from 'common/types/steam'
import { detectSteamDrm } from './drm'
import { aureliaworksActive } from './aureliaworks'
import {
  mergeLinuxHostRow,
  standInSelection,
  withStandIn
} from './stand_in_targets'
import {
  cancelSteamWineStop,
  ensureSteamWineRunner,
  scheduleSteamWineStop
} from './steam_wine_runner'

import type LogWriter from 'backend/logger/log_writer'

// Launches before a DLC change stops
const MAX_DLC_ATTEMPTS = 3
/** Games currently launched through the in-Wine Steam client. */
const macSteamRuntimeLaunches = new Set<string>()
const macAureliaworksLaunches = new Set<string>()

/**
 * Steam game manager.
 */
export default class SteamGame implements Game {
  public readonly id: string
  public readonly runner = 'steam'

  constructor(id: string) {
    this.id = id
  }

  getGameInfo(): GameInfo {
    const info = libraryManagerMap['steam'].getGameInfo(this.id)
    if (!info) {
      logError(
        [
          'Could not get game info for',
          `${this.id},`,
          'returning empty object. Something is probably gonna go wrong soon'
        ],
        LogPrefix.Steam
      )
      return {
        app_name: '',
        runner: 'steam',
        art_cover: '',
        art_square: '',
        install: {},
        is_installed: false,
        title: '',
        canRunOffline: false
      }
    }
    return info
  }

  async getSettings(): Promise<GameSettings> {
    return (
      GameConfig.get(this.id).config ||
      (await GameConfig.get(this.id).getSettings())
    )
  }

  /**
   * Builds and Steam modes Aurelia can launch, with the `play` flags for each.
   * Only viable choices are returned.
   */
  private async fetchLaunchTargets(): Promise<AureliaLaunchTarget[]> {
    if (this.isMacWindowsBuild()) {
      return this.macWindowsLaunchTargets()
    }
    const [res, standIn] = await Promise.all([
      runAurelia<AureliaLaunchTargetsResponse>(['launch-targets', this.id]),
      aureliaworksActive()
    ])
    return this.viableLaunchTargets(res.targets ?? [], standIn)
  }

  /**
   * Windows builds on macOS can run either through the in-Wine Steam client
   * (required by Steam DRM) or directly through Heroic's Wine setup.
   */
  private async macWindowsLaunchTargets(): Promise<AureliaLaunchTarget[]> {
    let runtime = await getSteamRuntimeStatus()
    if (runtime.installed && !runtime.runnerConfigured) {
      await ensureSteamWineRunner(false).catch((error) => {
        logWarning(
          [
            'Could not configure the Windows Steam Wine runner',
            describeError(error)
          ],
          LogPrefix.Steam
        )
      })
      runtime = await getSteamRuntimeStatus()
    }
    const runtimeReady = runtime.installed && runtime.runnerConfigured
    const loggedIn = runtimeReady && (runtime.loggedIn || runtime.savedLogin)
    const standIn = await aureliaworksActive()
    return [
      {
        id: 'windows-wine',
        platform: 'windows',
        steam_mode: 'wine',
        flags: ['--platform', 'windows', '--steam-mode', 'wine'],
        available: runtimeReady,
        missing: !runtimeReady
          ? 'steam-wine'
          : loggedIn
            ? null
            : 'steam-sign-in',
        default: !standIn && loggedIn
      },
      {
        id: 'windows-standalone',
        platform: 'windows',
        steam_mode: standIn ? 'aureliaworks' : 'none',
        flags: standIn ? ['--platform', 'windows', '--steam-mode', 'none'] : [],
        available: true,
        missing: null,
        default: standIn ? true : !loggedIn
      }
    ]
  }

  /**
   * Split native Linux by Steam mode, drop impossible choices.
   */
  private viableLaunchTargets(
    targets: AureliaLaunchTarget[],
    standIn: boolean
  ): AureliaLaunchTarget[] {
    const familyShare = !!libraryManagerMap['steam'].getGameInfo(this.id)
      ?.isFamilyShare
    const hostMissing = targets.some(
      (target) => target.missing === 'host-steam'
    )

    const expanded = mergeLinuxHostRow(targets).flatMap(
      (target): AureliaLaunchTarget[] => {
        if (target.platform !== 'linux') return [target]
        // Aurelia adds --steam for Family Sharing
        const baseFlags = target.flags.filter((flag) => flag !== '--steam')
        const hostTarget: AureliaLaunchTarget = {
          ...target,
          id: 'linux-host',
          steam_mode: 'host',
          flags: [...baseFlags, '--steam'],
          missing: target.missing ?? (hostMissing ? 'host-steam' : null),
          available: target.available && !hostMissing,
          default: familyShare && target.default
        }
        const standalone: AureliaLaunchTarget = {
          ...target,
          steam_mode: 'none',
          flags: baseFlags,
          default: !familyShare && target.default
        }
        return [standalone, hostTarget]
      }
    )

    if (standIn) return withStandIn(expanded)

    // Borrowed licences need a Steam client
    const viable = expanded.filter(
      (target) =>
        target.missing !== 'host-steam' &&
        !(familyShare && target.steam_mode === 'none')
    )

    if (viable.length && !viable.some((target) => target.default)) {
      const first = viable.find((target) => target.available)
      if (first) first.default = true
    }
    return viable
  }

  async getLaunchTargets(): Promise<SteamLaunchTargets> {
    if (!isSteamSupported() || !this.getGameInfo().is_installed) {
      return { targets: [] }
    }
    try {
      const targets = await this.fetchLaunchTargets()
      return {
        targets: targets.map((target) => ({
          id: target.id,
          platform: target.platform,
          steamMode: target.steam_mode,
          available: target.available,
          missing: target.missing,
          isDefault: target.default
        })),
        selected: standInSelection(
          configStore.get('steamLaunchTarget', {})[this.id],
          targets
        ),
        pinsPlatform: isLinux && (await aureliaPinsPlatform())
      }
    } catch (error) {
      logWarning(
        [`Failed to list launch targets for ${this.id}`, describeError(error)],
        LogPrefix.Steam
      )
      // Offline: keep the stored pick
      return {
        targets: [],
        selected: configStore.get('steamLaunchTarget', {})[this.id]
      }
    }
  }

  /**
   * Remember which launch target Play uses for this game.
   */
  setLaunchTarget(targetId: string): void {
    const map = configStore.get('steamLaunchTarget', {})
    // Empty id means automatic
    if (targetId) {
      map[this.id] = targetId
    } else {
      delete map[this.id]
    }
    configStore.set('steamLaunchTarget', map)
  }

  /**
   * The game settings closed with a new pick: with `platform-switch-install
   * switch`, hand it to Aurelia now so the download starts before the next
   * launch.
   */
  applyLaunchTarget(): void {
    const targetId = configStore.get('steamLaunchTarget', {})[this.id] ?? ''
    this.pinPlatformOnSwitch(targetId).catch((error: unknown) =>
      logError(
        [`Platform switch failed for ${this.id}`, describeError(error)],
        LogPrefix.Steam
      )
    )
  }

  /**
   * The chosen target if still installed, else Aurelia's default. Undefined when
   * Aurelia can't list targets (e.g. an older binary).
   */
  private async resolveLaunchTarget(
    logWriter: LogWriter
  ): Promise<AureliaLaunchTarget | undefined> {
    let targets: AureliaLaunchTarget[]
    try {
      targets = await this.fetchLaunchTargets()
    } catch (error) {
      await logWriter.logWarning([
        'Could not list launch targets, using legacy launch flags',
        describeError(error)
      ])
      return undefined
    }
    const selected = configStore.get('steamLaunchTarget', {})[this.id]
    const chosen = await this.chosenLaunchTarget(targets)
    if (selected && !chosen) {
      await logWriter.logWarning(
        `Launch target ${selected} is not available, using the default`
      )
    }
    return chosen ?? targets.find((target) => target.default)
  }

  private async chosenLaunchTarget(
    targets: AureliaLaunchTarget[]
  ): Promise<AureliaLaunchTarget | undefined> {
    const selected = standInSelection(
      configStore.get('steamLaunchTarget', {})[this.id],
      targets
    )
    if (!selected) return undefined
    return pickLaunchTarget(
      targets,
      selected,
      isLinux && (await aureliaPinsPlatform())
    )
  }

  /**
   * Set or clear the game's enforced platform in Aurelia. With Aurelia's
   * `platform-switch-install switch` this downloads the picked version right
   * away, shown in the download manager. Returns the failure text, if any;
   * `aborted` when the user cancelled it.
   */
  private async setPinnedPlatform(
    pinned: 'linux' | 'windows' | undefined,
    logWriter?: LogWriter
  ): Promise<{ failure?: string; aborted?: boolean }> {
    const platformInstall = this.platformInstallTracker(
      this.getGameInfo(),
      // During a launch the game starts afterwards
      logWriter ? 'playing' : undefined,
      logWriter
    )
    const res = await libraryManagerMap['steam'].runRunnerCommand(
      [
        'config',
        'game',
        this.id,
        ...(pinned ? ['--platform', pinned] : ['--no-platform']),
        '--json'
      ],
      {
        abortId: this.id,
        fullOutput: true,
        logWriters: logWriter ? [logWriter] : [],
        onOutput: platformInstall.onOutput
      }
    )
    await platformInstall.settle()
    try {
      // Non-zero exits resolve too
      parseAureliaJson(res)
      return {}
    } catch (error) {
      const failure = describeError(error)
      const aborted = error instanceof AureliaError && error.aborted
      logWarning(
        [`Could not set the platform for ${this.id}`, failure],
        LogPrefix.Steam
      )
      return { failure, aborted }
    }
  }

  private async pinPlatformOnSwitch(targetId: string): Promise<void> {
    if (!isLinux || !(await aureliaPinsPlatform())) return
    try {
      if ((await getSteamPlatformSwitchInstall()) !== 'switch') return
    } catch (error) {
      logWarning(
        ['Unable to read the platform switch setting', describeError(error)],
        LogPrefix.Steam
      )
      return
    }
    const pinned = targetId.startsWith('linux')
      ? 'linux'
      : targetId.startsWith('windows')
        ? 'windows'
        : undefined
    const { failure, aborted } = await this.setPinnedPlatform(pinned)
    if (failure && !aborted) {
      showDialogBoxModalAuto({
        title: t(
          'box.error.steam-platform-switch.title',
          'Could not switch the game version'
        ),
        message: failure,
        type: 'ERROR'
      })
    }
    try {
      await libraryManagerMap['steam'].refresh()
      sendFrontendMessage('refreshLibrary', 'steam')
    } catch (error) {
      logWarning(
        [`Failed to refresh Steam library for ${this.id}`, error],
        LogPrefix.Steam
      )
    }
  }

  /**
   * Hand the picked platform to Aurelia as the game's enforced platform, so
   * Play runs only that build and Aurelia reinstalls it after Steam swapped
   * it. Returns the `play` flags for the target.
   */
  private async applyPlatformPin(
    target: AureliaLaunchTarget,
    logWriter: LogWriter
  ): Promise<string[]> {
    if (!isLinux || !(await aureliaPinsPlatform())) return target.flags
    const selected = standInSelection(
      configStore.get('steamLaunchTarget', {})[this.id],
      [target]
    )
    // Automatic: Aurelia picks, nothing enforced
    const pinned =
      selected === target.id && target.platform !== 'macos'
        ? target.platform
        : undefined
    const { failure } = await this.setPinnedPlatform(pinned, logWriter)
    if (failure) {
      await logWriter.logWarning(`Platform not enforced: ${failure}`)
      return target.flags
    }
    if (!pinned) return target.flags
    await logWriter.logInfo(`Enforced platform: ${pinned}`)
    // An explicit --platform would override the enforced one
    return withoutPlatformFlag(target.flags)
  }

  /**
   * The platform Play would start.
   */
  async getLaunchPlatform(): Promise<string> {
    const installed = String(this.getGameInfo().install.platform ?? '')
    try {
      const targets = await this.fetchLaunchTargets()
      const target =
        (await this.chosenLaunchTarget(targets)) ??
        targets.find((value) => value.default)
      return target?.platform ?? installed
    } catch (error) {
      logWarning(
        [`Failed to list launch targets for ${this.id}`, describeError(error)],
        LogPrefix.Steam
      )
      return installed
    }
  }

  /**
   * Shows the game version Aurelia downloads while starting the game in the
   * download manager: current download with progress, then history. Call
   * `settle` when `play` ends, in case it stopped mid-download.
   */
  private platformInstallTracker(
    gameInfo: GameInfo,
    // Status once the download is done, if the game goes on to start
    statusAfter: 'playing' | undefined,
    logWriter?: LogWriter
  ): { onOutput: (data: string) => void; settle: () => Promise<void> } {
    type Finish = ((status: DMStatus) => Promise<void>) | undefined
    // Pending until the queue module loads
    let tracking: Promise<Finish> | undefined
    // Set once the queue shows it
    let tracked = false
    const forwardProgress = makeAureliaProgressHandler(this.id, 'installing')

    const end = async (status: DMStatus): Promise<boolean> => {
      const pending = tracking
      tracking = undefined
      tracked = false
      const finish = await pending
      if (!finish) return false
      await finish(status)
      return true
    }

    const onInstallEvent = makeAureliaPlatformInstallHandler(
      ({ state, platform }) => {
        if (state === 'started') {
          void logWriter?.logInfo(
            `Aurelia is installing the ${platform} version`
          )
          const now = Date.now()
          // Lazy: queue imports store managers
          tracking = import('backend/downloadmanager/downloadqueue').then(
            ({ trackExternalDownload }) => {
              const finish = trackExternalDownload({
                type: 'install',
                params: {
                  appName: this.id,
                  runner: 'steam',
                  gameInfo,
                  path: gameInfo.install.install_path ?? '',
                  platformToInstall: platform === 'linux' ? 'linux' : 'Windows'
                },
                addToQueueTime: now,
                startTime: now,
                endTime: 0
              })
              if (finish) {
                tracked = true
                sendGameStatusUpdate({
                  appName: this.id,
                  runner: 'steam',
                  status: 'installing'
                })
              }
              return finish
            }
          )
          return
        }
        void end(state === 'finished' ? 'done' : 'error').then((wasTracked) => {
          // Queue said done; game starts now
          if (wasTracked && state === 'finished' && statusAfter) {
            sendGameStatusUpdate({
              appName: this.id,
              runner: 'steam',
              status: statusAfter
            })
          }
        })
      }
    )

    return {
      onOutput: (data: string) => {
        onInstallEvent(data)
        if (tracked) forwardProgress(data)
      },
      settle: async () => {
        await end('abort')
      }
    }
  }

  /**
   * Usable `--launch-option` id for Play.
   */
  private async resolveLaunchOptionId(
    launchArguments: LaunchOption | undefined,
    logWriter: LogWriter
  ): Promise<string | undefined> {
    if (!launchArguments || launchArguments.type === 'dlc') return undefined
    if (launchArguments.type === 'altExe') return undefined
    const id = launchArguments.steamLaunchId
    if (!id) return undefined

    const options = await libraryManagerMap['steam'].getLaunchOptions(this.id)
    const usable = options.some(
      (option) =>
        (option.type === undefined || option.type === 'basic') &&
        option.steamLaunchId === id
    )
    if (!usable) {
      await logWriter.logWarning(
        `Launch option ${id} does not match this build, using the default`
      )
      return undefined
    }
    // One option needs no flag
    if (options.length < 2) return undefined

    if (!(await aureliaSupportsLaunchOption())) {
      await logWriter.logWarning(
        'This Aurelia version cannot select launch options, using the default'
      )
      return undefined
    }
    return id
  }

  /**
   * The Windows launch entry Heroic should start for a macOS Wine launch.
   */
  private async fetchWindowsLaunchEntry(
    launchArguments: LaunchOption | undefined,
    logWriter: LogWriter
  ): Promise<AureliaLaunchOption | undefined> {
    let response: AureliaLaunchOptionsResponse
    try {
      response = await runAurelia<AureliaLaunchOptionsResponse>([
        'launch-options',
        this.id
      ])
    } catch (error) {
      await logWriter.logWarning(
        `Could not list Windows launch options: ${describeError(error)}`
      )
      return undefined
    }
    const options = (response.launch_options ?? []).filter(
      (option) =>
        option.executable &&
        (!option.oslist ||
          option.oslist
            .toLowerCase()
            .split(',')
            .some((os) => os.trim() === 'windows'))
    )
    if (!options.length) {
      await logWriter.logWarning('No Windows launch options found')
      return undefined
    }

    const selectedId =
      launchArguments &&
      launchArguments.type !== 'dlc' &&
      launchArguments.type !== 'altExe'
        ? launchArguments.steamLaunchId
        : undefined
    if (selectedId) {
      const selected = options.find(
        (option) => String(option.id) === String(selectedId)
      )
      if (selected) return selected
      await logWriter.logWarning(
        `Launch option ${selectedId} is not a Windows launch option, using the default`
      )
    }
    return options.find((option) => String(option.id) === '0') ?? options[0]
  }

  /**
   * Starts a Windows Steam build through Heroic's Wine settings on macOS.
   */
  private async launchWindowsGameOnMac(
    gameInfo: GameInfo,
    gameSettings: GameSettings,
    launchArguments: LaunchOption | undefined,
    wrappers: string[],
    logWriter: LogWriter
  ): Promise<boolean> {
    const installPath = gameInfo.install.install_path
    if (!installPath) {
      return false
    }

    const entry = await this.fetchWindowsLaunchEntry(launchArguments, logWriter)
    if (!entry?.executable) {
      showDialogBoxModalAuto({
        title: t('box.error.launchAborted', 'Launch aborted'),
        message: t(
          'box.error.steam.no-windows-build',
          'This Steam game has no Windows launch entry to start.'
        ),
        type: 'ERROR'
      })
      return false
    }

    const overrideExe =
      gameSettings.targetExe ||
      (launchArguments?.type === 'altExe'
        ? launchArguments.executable
        : undefined)
    const executable =
      overrideExe ?? this.installRelativePath(installPath, entry.executable)
    const workingDir = entry.working_dir?.trim()
      ? this.installRelativePath(installPath, entry.working_dir)
      : installPath

    if (!existsSync(executable)) {
      await logWriter.logError(`Executable not found: ${executable}`)
      showDialogBoxModalAuto({
        title: t('box.error.launchAborted', 'Launch aborted'),
        message: t(
          'box.error.steam.exe-not-found',
          'The game executable was not found at {{path}}',
          { path: executable }
        ),
        type: 'ERROR'
      })
      return false
    }

    if (!existsSync(workingDir)) {
      mkdirSync(workingDir, { recursive: true })
    }

    const args = splitArgs(entry.arguments ?? '')
    const launchWrappers = [...wrappers]
    const envOptions = (gameSettings.enviromentOptions ?? []).map((entry) => ({
      ...entry
    }))
    const setEnv = (name: string, value: string) => {
      const existing = envOptions.find((option) => option.key === name)
      if (existing) {
        existing.value = value
      } else {
        envOptions.push({ key: name, value })
      }
    }

    const launcherArgs = gameSettings.launcherArgs?.trim()
    if (launcherArgs?.includes('%command%')) {
      const steamLine = parseSteamLaunchLine(launcherArgs)
      for (const [name, value] of steamLine?.env ?? []) {
        setEnv(name, value)
      }
      launchWrappers.push(...(steamLine?.wrappers ?? []))
      args.push(...(steamLine?.args ?? []))
    } else if (launcherArgs) {
      args.push(...splitArgs(launcherArgs))
    }

    setEnv('SteamAppId', this.id)
    setEnv('SteamGameId', this.id)
    const steamDlls =
      'steamclient=n;steamclient64=n;steam_api=n;steam_api64=n;vstdlib_s=n;tier0_s=n'
    const dllOverrides = envOptions.find(
      (option) => option.key.toLowerCase() === 'winedlloverrides'
    )
    if (dllOverrides) {
      dllOverrides.value = [dllOverrides.value, steamDlls]
        .filter(Boolean)
        .join(';')
    } else {
      envOptions.push({ key: 'WINEDLLOVERRIDES', value: steamDlls })
    }

    const appIdFile = join(workingDir, 'steam_appid.txt')
    if (!existsSync(appIdFile)) {
      try {
        writeFileSync(appIdFile, this.id)
      } catch (error) {
        logWarning(
          [`Could not write ${appIdFile}`, describeError(error)],
          LogPrefix.Steam
        )
      }
    }

    await logWriter.logInfo(`Executable: ${executable}`)
    await logWriter.logInfo(`Working directory: ${workingDir}`)
    if (args.length)
      await logWriter.logInfo(`Game arguments: ${args.join(' ')}`)

    const { code } = await runWineCommand({
      commandParts: [executable, ...args],
      gameSettings: { ...gameSettings, enviromentOptions: envOptions },
      wait: true,
      protonVerb: 'waitforexitandrun',
      gameInstallPath: installPath,
      startFolder: workingDir,
      options: {
        env: setupWrapperEnvVars({ appName: this.id, appRunner: 'steam' }),
        wrappers: launchWrappers,
        logWriters: [logWriter],
        logMessagePrefix: `Launching ${gameInfo.title}`
      }
    })
    if (code) {
      await logWriter.logWarning(`Game exited with code ${code}`)
    }
    return true
  }

  /**
   * Steam DRM and Steamworks markers on the launch executable.
   */
  private async getSteamDrmInfo(): Promise<SteamDrmInfo> {
    const info = this.getGameInfo()
    const installPath = info.install.install_path
    const unscanned: SteamDrmInfo = {
      steamDrm: false,
      steamworks: false,
      scanned: false,
      storeChecked: false
    }
    if (!isSteamSupported() || !info.is_installed || !installPath) {
      return unscanned
    }

    let executable: string | undefined
    try {
      const response = await runAurelia<AureliaLaunchOptionsResponse>([
        'launch-options',
        this.id
      ])
      const options = (response.launch_options ?? []).filter(
        (option) => option.executable
      )
      const entry =
        options.find((option) => String(option.id) === '0') ?? options[0]
      if (entry?.executable) {
        executable = this.installRelativePath(installPath, entry.executable)
      }
    } catch (error) {
      logWarning(
        [
          `Unable to read launch options for ${this.id} DRM detection:`,
          describeError(error)
        ],
        LogPrefix.Steam
      )
    }

    if (!executable) {
      return unscanned
    }
    return detectSteamDrm(installPath, executable)
  }

  async getExtraInfo(lang = 'en-US'): Promise<ExtraInfo> {
    const steamLang = toSteamApiLanguage(lang)
    const cacheKey = `${this.id}-${steamLang}`
    const cached = extraInfoStore.get(cacheKey)
    if (cached) {
      return cached
    }

    const localDrm = await this.getSteamDrmInfo()
    const empty: ExtraInfo = {
      about: { description: '', shortDescription: '' },
      reqs: [],
      releaseDate: undefined,
      storeUrl: libraryManagerMap['steam'].getGameInfo(this.id)?.store_url,
      changelog: undefined,
      genres: [],
      steamDrm: localDrm
    }

    if (!isSteamSupported()) {
      return empty
    }

    if (!libraryManagerMap['steam'].getGameInfo(this.id)) {
      return empty
    }

    return steamCall(
      async () => {
        const [[details], screenshots] = await Promise.all([
          fetchAureliaInfo([this.id], {
            extended: true,
            language: steamLang
          }),
          fetchSteamScreenshots(this.id)
        ])
        if (!details) {
          return empty
        }

        // `--extended` populate rich fields
        const ext = details.extended ?? {}
        const storeChecked =
          !!details.extended && 'drm_notice' in details.extended
        const assets = details.assets ?? {}

        const extraInfo: ExtraInfo = {
          about: {
            description:
              stripSteamMarkup(details.full_description) ||
              details.description ||
              '',
            shortDescription: details.description ?? ''
          },
          reqs: buildReqs(
            ext.requirements?.minimum,
            ext.requirements?.recommended
          ),
          releaseDate: details.release_date || undefined,
          storeUrl: details.store_url,
          changelog: undefined,
          genres: ext.genres ?? [],
          // Artwork URLs are baked into Aurelia's response.
          background: assets.hero || assets.background,
          cover: assets.header,
          score:
            typeof ext.metacritic === 'number'
              ? String(ext.metacritic)
              : undefined,
          platforms: toInstallPlatforms(details.platforms),
          screenshots,
          steamDrm: {
            ...localDrm,
            notice: ext.drm_notice ?? undefined,
            storeChecked
          }
        }

        extraInfoStore.set(cacheKey, extraInfo)
        return extraInfo
      },
      {
        fallback: empty,
        failure: `Unable to get Steam store info for ${this.id}`,
        report: { appId: this.id, data: 'storeInfo' }
      }
    )
  }

  async getAchievements(lang = 'en-US'): Promise<GameAchievement[]> {
    return steamCall(
      async () => {
        const res = await runAurelia<AureliaAchievementsResponse>([
          'achievements',
          this.id,
          '-l',
          toSteamApiLanguage(lang)
        ])
        return (res.achievements ?? []).map((a) => ({
          achievement_id: a.achievement_id,
          achievement_key: a.achievement_key,
          visible: a.visible ?? true,
          name: a.name,
          description: a.description,
          image_url_unlocked: a.image_url_unlocked ?? '',
          image_url_locked: a.image_url_locked ?? '',
          rarity: a.rarity ?? 0,
          date_unlocked: a.date_unlocked ?? null,
          rarity_level_description: '',
          rarity_level_slug: ''
        }))
      },
      {
        fallback: [],
        failure: `Unable to get Steam achievements for ${this.id}`,
        report: { appId: this.id, data: 'achievements' },
        level: 'warning'
      }
    )
  }

  /**
   * Enables or disables an owned DLC (`aurelia enable`/`disable <dlcAppId>`).
   * (see {@link applyPendingDlcChanges}) to make it permanent.
   */
  async setDlcEnabled(dlcAppId: string, enabled: boolean): Promise<void> {
    if (!isSteamSupported()) {
      return
    }
    const verb = enabled ? 'enable' : 'disable'
    try {
      await runAurelia([verb, dlcAppId])
    } catch (error) {
      logError(
        [`Unable to ${verb} Steam DLC ${dlcAppId}`, describeError(error)],
        LogPrefix.Steam
      )
      throw error
    }

    const pending = configStore
      .get('pendingDlc', [])
      .filter((change) => change.appId !== dlcAppId)
    pending.push({ appId: dlcAppId, enable: enabled })
    configStore.set('pendingDlc', pending)
  }

  /**
   * Makes any queued DLC enable/disable permanent by re-applying it with `--restart-steam`
   */
  private async applyPendingDlcChanges(): Promise<void> {
    const pending = configStore.get('pendingDlc', [])
    if (!pending.length) {
      return
    }
    logInfo(
      `Applying ${pending.length} pending Steam DLC change(s) with a Steam restart`,
      LogPrefix.Steam
    )
    // Failed batches retry, then give up
    const remaining: typeof pending = []
    const abandoned: typeof pending = []
    // One Steam restart per direction.
    for (const enable of [false, true]) {
      const ids = pending
        .filter((change) => change.enable === enable)
        .map((change) => change.appId)
      if (!ids.length) {
        continue
      }
      try {
        await runAurelia([
          enable ? 'enable' : 'disable',
          ...ids,
          '--restart-steam'
        ])
      } catch (error) {
        logWarning(
          [
            `Unable to apply pending DLC change for ${ids.join(', ')}`,
            describeError(error)
          ],
          LogPrefix.Steam
        )
        for (const change of pending) {
          if (change.enable !== enable) continue
          const attempts = (change.attempts ?? 0) + 1
          if (attempts < MAX_DLC_ATTEMPTS) {
            remaining.push({ ...change, attempts })
          } else {
            abandoned.push(change)
          }
        }
      }
    }
    if (abandoned.length) {
      this.reportAbandonedDlcChanges(abandoned)
    }
    if (remaining.length) {
      configStore.set('pendingDlc', remaining)
    } else {
      configStore.delete('pendingDlc')
    }
  }

  /** Warn about DLC changes given up. */
  private reportAbandonedDlcChanges(changes: SteamPendingDlcChange[]): void {
    const ids = changes.map((change) => change.appId).join(', ')
    logWarning(
      `Gave up on DLC change for ${ids} after ${MAX_DLC_ATTEMPTS} attempts`,
      LogPrefix.Steam
    )
    showDialogBoxModalAuto({
      title: t('box.warning.title', 'Warning'),
      message: t(
        'box.warning.steam.dlcChangeFailed',
        'Steam could not apply the DLC change for {{ids}} after {{attempts}} attempts. Toggle the DLC again to retry.',
        { ids, attempts: MAX_DLC_ATTEMPTS }
      ),
      type: 'MESSAGE'
    })
  }

  /**
   * streaming maintenance commands (install/update/verify)
   */
  private async runStreamingCommand(
    commandParts: string[],
    status: Status,
    logType: 'install' | 'update' | 'repair',
    onResult?: (result: unknown) => void
  ): Promise<InstallResult> {
    const logWriter = await createGameLogWriter(this.id, 'steam', logType)
    const res = await libraryManagerMap['steam'].runRunnerCommand(
      [...commandParts, '--json'],
      {
        abortId: this.id,
        logWriters: [logWriter],
        onOutput: makeAureliaProgressHandler(this.id, status),
        logMessagePrefix: `${status} ${this.id}`
      }
    )

    if (res.abort) {
      return { status: 'abort' }
    }
    try {
      onResult?.(parseAureliaJson(res))
    } catch (error) {
      // Paused or stopped, not failed.
      if (
        error instanceof AureliaError &&
        (error.aborted || error.kind === 'cancelled')
      ) {
        return { status: 'abort' }
      }
      // Typed result beats spawn noise.
      const typed = error instanceof AureliaError && error.kind
      const message =
        !typed && res.error && !res.error.includes('signal')
          ? res.error
          : describeError(error)
      logError([`Failed to ${status} ${this.id}`, message], LogPrefix.Steam)
      return {
        status: 'error',
        error: message,
        kind: error instanceof AureliaError ? error.kind : undefined
      }
    }
    return { status: 'done' }
  }

  async importGame(path: string): Promise<ExecResult> {
    if (!isSteamSupported()) {
      return { stdout: '', stderr: STEAM_UNSUPPORTED }
    }
    const importLogWriter = await createGameLogWriter(
      this.id,
      'steam',
      'import'
    )
    const res = await libraryManagerMap['steam'].runRunnerCommand(
      ['import', this.id, path, '--json'],
      { abortId: this.id, logWriters: [importLogWriter] }
    )
    if (res.error) {
      logError(['Failed to import', this.id, res.error], LogPrefix.Steam)
      // Error JSON may name it.
      reportSteamRunning(`${res.error}\n${res.stdout}\n${res.stderr}`)
      return { stdout: '', stderr: res.error }
    }
    await libraryManagerMap['steam'].refresh()
    sendFrontendMessage('refreshLibrary', 'steam')
    return { stdout: res.stdout, stderr: res.stderr }
  }

  // TODO: Add Aurelia Functionality here
  onInstallOrUpdateOutput(): void {
    return
  }

  private invalidateExtraInfoCache() {
    const language = GlobalConfig.get().getSettings().language || 'en-US'
    extraInfoStore.delete(`${this.id}-${toSteamApiLanguage(language)}`)
  }

  async install({
    platformToInstall,
    path,
    installLanguage,
    installDlcs,
    skippedDlcs
  }: InstallArgs): Promise<InstallResult> {
    if (!isSteamSupported()) {
      logWarning(
        `Steam import is disabled, cannot install ${this.id}`,
        LogPrefix.Steam
      )
      return { status: 'error', error: STEAM_UNSUPPORTED }
    }

    const gameInfo = this.getGameInfo()
    const libraryRoot = toSteamLibraryRoot(path)
    logInfo(
      `Installing ${gameInfo.title} (${this.id})${
        libraryRoot ? ` into ${libraryRoot}` : ''
      }`,
      LogPrefix.Steam
    )

    const platformArg = aureliaPlatform(platformToInstall)
    const commandParts = (await this.canResumeInstall(libraryRoot, platformArg))
      ? // Same options; reuses the partial files.
        ['install', 'resume', this.id]
      : [
          'install',
          this.id,
          ...(platformArg ? ['-p', platformArg] : []),
          // Install into the chosen Steam library folder
          ...(libraryRoot ? ['--library', libraryRoot] : []),
          ...installLanguageArgs(installLanguage),
          ...dlcSelectionArgs(installDlcs, skippedDlcs)
        ]

    const result = await this.runStreamingCommand(
      commandParts,
      'installing',
      'install'
    )

    if (result.status === 'done') {
      this.invalidateExtraInfoCache()
      void this.addShortcuts()
      await libraryManagerMap['steam'].markInstalled(this.id)
      logInfo(
        `Steam finished installing ${gameInfo.title} (${this.id})`,
        LogPrefix.Steam
      )
    }
    return result
  }

  // TODO: Add Heroic handler to Aurelia
  // Currently Aurelia handles Proton layer
  isNative(): boolean {
    return !this.isMacWindowsBuild()
  }

  private isMacWindowsBuild(): boolean {
    return isMac && this.getGameInfo().install.platform === 'windows'
  }

  private installRelativePath(installPath: string, relative: string): string {
    const cleaned = relative.trim().replace(/^[/\\]+/, '')
    if (!cleaned) return installPath
    return join(installPath, ...cleaned.split(/[/\\]+/).filter(Boolean))
  }

  async addShortcuts(fromMenu?: boolean): Promise<void> {
    return addShortcutsUtil(this, fromMenu)
  }

  async removeShortcuts(): Promise<void> {
    return removeShortcutsUtil(this)
  }

  /**
   * Runs a Steam Cloud sync.
   *
   * Aurelia never overwrites a save by timestamp alone: it compares content
   * hashes and, when the cloud and local copies have *diverged* (each changed
   * independently since they last agreed), leaves both untouched and reports a
   * conflict instead. When that happens we ask the user which side to keep and
   * re-run the sync with `--resolve`, so no progress is silently lost.
   *
   * Incomplete syncs are reported, never swallowed.
   */
  private async syncCloudSaves(
    direction: 'up' | 'down',
    logWriter: LogWriter
  ): Promise<void> {
    const action = direction === 'down' ? 'download' : 'upload'
    markCloudSyncing(this.id)
    try {
      await logWriter.logInfo(`Steam Cloud sync (${action})`)
      let result = await runAurelia<AureliaCloudSyncResponse>(
        ['cloud', 'sync', this.id, `--${direction}`],
        {
          abortId: `${this.id}-cloud-${direction}`,
          logWriters: [logWriter]
        }
      )
      if (result?.status === 'conflicts' && result.conflicts?.length) {
        // Reflect the post-resolution state, not the conflict we just cleared.
        result =
          (await this.resolveCloudConflicts(
            result.conflicts,
            logWriter,
            direction
          )) ?? result
      }
      recordCloudSyncResult(this.id, result)
      await this.reportIncompleteCloudSync(result, direction, logWriter)
    } catch (error) {
      const message = describeError(error)
      recordCloudSyncError(this.id, message)
      logWarning(
        [`Failed to ${action} Steam Cloud saves for ${this.id}`, message],
        LogPrefix.Steam
      )
    }
  }

  /** Pass the runtime choice to Aurelia. */
  private async applyLinuxRuntime(
    gameSettings: GameSettings,
    nativeBuild: boolean,
    logWriter: LogWriter
  ): Promise<void> {
    // Proton picks its own runtime
    if (!isLinux || !nativeBuild) return
    const choice = gameSettings.aureliaLinuxRuntime ?? 'auto'
    try {
      const applied = await applySteamLinuxRuntime(this.id, choice)
      if (applied && choice !== 'auto') {
        await logWriter.logInfo(`Steam Linux Runtime: ${choice}`)
      }
    } catch (error) {
      const message = describeError(error)
      logWarning(
        [`Could not set the Steam Linux Runtime for ${this.id}`, message],
        LogPrefix.Steam
      )
      await logWriter.logWarning(`Steam Linux Runtime not applied: ${message}`)
    }
  }

  /** Pass the custom prefix to Aurelia. */
  private async applyPrefix(
    gameSettings: GameSettings,
    logWriter?: LogWriter
  ): Promise<void> {
    const args = aureliaPrefixArgs(gameSettings.steamPrefix, userHome)
    const dir = args[1]
    try {
      await runAurelia(['config', 'game', this.id, ...args])
      if (dir) await logWriter?.logInfo(`Wine prefix: ${dir}/pfx`)
    } catch (error) {
      // Older Aurelia lacks --prefix
      if (!dir) return
      const message = describeError(error)
      logWarning(
        [`Could not set the Wine prefix for ${this.id}`, message],
        LogPrefix.Steam
      )
      await logWriter?.logWarning(`Custom Wine prefix not applied: ${message}`)
    }
  }

  /** Pass Heroic launch settings to Aurelia. */
  private async applyLaunchOptions(
    gameSettings: GameSettings,
    wrappers: string[],
    usesProton: boolean,
    logWriter: LogWriter
  ): Promise<void> {
    const env: Record<string, string> = usesProton
      ? setupProtonSettingsEnvVars(gameSettings)
      : {}
    if (gameSettings.nvidiaPrime) {
      env.DRI_PRIME = '1'
      env.__NV_PRIME_RENDER_OFFLOAD = '1'
      env.__GLX_VENDOR_LIBRARY_NAME = 'nvidia'
    }
    for (const entry of gameSettings.enviromentOptions ?? []) {
      env[entry.key] = removeQuoteIfNecessary(entry.value)
    }
    const { line, skippedEnv } = buildAureliaLaunchOptions({
      env,
      wrappers,
      launcherArgs: gameSettings.launcherArgs
    })
    if (skippedEnv.length) {
      await logWriter.logWarning(
        `Ignoring environment variables with invalid names: ${skippedEnv.join(', ')}`
      )
    }
    try {
      await runAurelia([
        'config',
        'game',
        this.id,
        ...(line ? ['--launch-options', line] : ['--no-launch-options'])
      ])
      if (line) await logWriter.logInfo(`Launch options: ${line}`)
    } catch (error) {
      const message = describeError(error)
      logWarning(
        [`Could not set launch options for ${this.id}`, message],
        LogPrefix.Steam
      )
      await logWriter.logWarning(`Launch options not applied: ${message}`)
    }
  }

  /** Show Aurelia's reason for a refusal. */
  private async showLaunchFailure(
    res: ExecResult,
    logWriter: LogWriter
  ): Promise<void> {
    let message = res.error ?? ''
    try {
      parseAureliaJson(res)
    } catch (error) {
      if (error instanceof AureliaError) {
        if (error.aborted) return
        message = error.hint
          ? `${error.message}\n\n${error.hint}`
          : error.message
      }
    }
    await logWriter.logError(['Launch failed:', message])
    showDialogBoxModalAuto({
      title: t('box.error.launchAborted', 'Launch aborted'),
      message,
      type: 'ERROR'
    })
  }

  /** Tells the user when Aurelia started Steam anyway. */
  private async reportForcedSteam(
    stdout: string,
    logWriter: LogWriter
  ): Promise<void> {
    let forced: string | undefined
    try {
      forced = parseAureliaJson<{ steam_forced?: string }>({
        stdout,
        stderr: ''
      })?.steam_forced
    } catch {
      return
    }
    if (!forced) return
    const reason =
      forced === 'family-shared'
        ? 'it is shared with you through Steam Family'
        : 'its licence could not be confirmed without Steam'
    const message = `Steam was started for this game because ${reason}.`
    logWarning([`${this.id}:`, message], LogPrefix.Steam)
    await logWriter.logWarning(message)
  }

  /** Unset means on, like Steam. */
  /** Heroic syncs; `play` must not. */
  private async keepAureliaFromSyncing(logWriter: LogWriter): Promise<void> {
    const result = await disableAureliaCloudSync(this.id)
    if (result === 'unsupported') {
      await logWriter.logWarning(
        "Aurelia's own Steam Cloud sync could not be turned off; update Aurelia. Saves may sync twice."
      )
    } else if (result === 'game-override') {
      await logWriter.logWarning(
        `Aurelia still syncs Steam Cloud for this game (per-game override); clear it with 'aurelia config game ${this.id} --cloud-sync auto'.`
      )
    }
  }

  private async shouldAutoSyncSaves(): Promise<boolean> {
    const { autoSyncSaves } = await this.getSettings()
    return (autoSyncSaves ?? true) && isOnline()
  }

  /** Last recorded Cloud sync outcome, for the library/game-page icon. */
  getCloudSyncStatus(): SteamCloudSyncStatus {
    return getCloudSyncStatus(this.id)
  }

  /**
   * Runs `cloud sync` and records the outcome, so a failure is reported to the
   * UI as a sync status rather than thrown.
   */
  private async recordedCloudSync(
    args: string[],
    failure: string
  ): Promise<SteamCloudSyncStatus> {
    markCloudSyncing(this.id)
    try {
      const result = await runAurelia<AureliaCloudSyncResponse>([
        'cloud',
        'sync',
        this.id,
        ...args
      ])
      return recordCloudSyncResult(this.id, result)
    } catch (error) {
      const message = describeError(error)
      logError([failure, message], LogPrefix.Steam)
      return recordCloudSyncError(this.id, message)
    }
  }

  /**
   * User-initiated Cloud sync from the UI
   */
  async runCloudSync(
    direction: SteamCloudSyncDirection
  ): Promise<SteamCloudSyncStatus> {
    return this.recordedCloudSync(
      direction === 'both' ? [] : [`--${direction}`],
      `Failed to sync Steam Cloud saves for ${this.id}`
    )
  }

  /**
   * Resolves a detected Cloud conflict by keeping one side, then re-syncing.
   */
  async resolveCloudSync(
    resolve: 'cloud' | 'local'
  ): Promise<SteamCloudSyncStatus> {
    return this.recordedCloudSync(
      ['--resolve', resolve],
      `Failed to resolve Steam Cloud conflict for ${this.id}`
    )
  }

  /** Lists the game's Steam Cloud files. */
  async listCloudFiles(): Promise<SteamCloudFile[]> {
    try {
      const result = await runAurelia<{ files?: SteamCloudFile[] }>([
        'cloud',
        'list',
        this.id
      ])
      return result?.files ?? []
    } catch (error) {
      logError(
        [
          `Failed to list Steam Cloud files for ${this.id}`,
          describeError(error)
        ],
        LogPrefix.Steam
      )
      return []
    }
  }

  /** Warn when synced saves are missing. */
  private async reportIncompleteCloudSync(
    result: AureliaCloudSyncResponse | undefined,
    direction: 'up' | 'down',
    logWriter: LogWriter
  ): Promise<void> {
    if (!result) return
    const failed = result.failed ?? []
    const skipped = result.skipped ?? []
    if (!failed.length && !skipped.length) return

    const title = this.getGameInfo().title || this.id
    const details: string[] = []
    if (failed.length) {
      details.push(
        `${failed.length} file(s) failed to transfer: ${failed
          .slice(0, 3)
          .map((f) => `${f.filename} (${f.error})`)
          .join('; ')}`
      )
    }
    if (skipped.length) {
      const tokens = result.skipped_root_tokens ?? []
      details.push(
        `${skipped.length} file(s) could not be placed on disk${
          tokens.length ? ` (unmapped root: ${tokens.join(', ')})` : ''
        }`
      )
    }
    if (result.wine_prefix) {
      details.push(`Save prefix: ${result.wine_prefix}`)
    }
    const summary = details.join('\n')

    logWarning(
      [`Steam Cloud sync for ${this.id} was incomplete`, summary],
      LogPrefix.Steam
    )
    await logWriter.logWarning(`Steam Cloud sync incomplete\n${summary}`)

    // Only a download precedes play
    if (direction !== 'down') return

    await dialog.showMessageBox({
      type: 'warning',
      title: t(
        'box.steam.cloudIncomplete.title',
        'Steam Cloud saves incomplete'
      ),
      message: t(
        'box.steam.cloudIncomplete.message',
        'Not all Cloud saves for {{game}} could be downloaded, so the saves on this PC are incomplete. Playing now may overwrite the missing progress in the Cloud.\n\n{{details}}',
        { game: title, details: summary }
      ),
      buttons: [t('box.ok', 'Ok')]
    })
  }

  /**
   * Prompt the user to keep either the Steam Cloud copy or the on-disk copy of
   * the diverged save(s), then re-run the sync with that choice. Dismissing the
   * prompt leaves both copies as-is (nothing is lost; it can be resolved later).
   *
   * Without `direction` Aurelia syncs both ways.
   */
  private async resolveCloudConflicts(
    conflicts: AureliaCloudConflict[],
    logWriter?: LogWriter,
    direction?: 'up' | 'down'
  ): Promise<AureliaCloudSyncResponse | undefined> {
    const title = this.getGameInfo().title || this.id
    const fileList = conflicts.map((c) => `• ${c.filename}`).join('\n')
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      title: t('box.steam.cloudConflict.title', 'Steam Cloud save conflict'),
      message: t(
        'box.steam.cloudConflict.message',
        'The Cloud and local saves for {{game}} have diverged — both were changed since they last matched. Choose which copy to keep:\n\n{{files}}',
        { game: title, files: fileList }
      ),
      buttons: [
        t('box.steam.cloudConflict.keepCloud', 'Use Steam Cloud save'),
        t('box.steam.cloudConflict.keepLocal', 'Use this PC’s save'),
        t('box.cancel', 'Cancel')
      ],
      cancelId: 2,
      defaultId: 0
    })

    const resolve =
      response === 0 ? 'cloud' : response === 1 ? 'local' : undefined
    if (!resolve) {
      logWarning(
        `Steam Cloud conflict for ${this.id} left unresolved by the user`,
        LogPrefix.Steam
      )
      await logWriter?.logWarning('Steam Cloud conflict left unresolved')
      return undefined
    }

    await logWriter?.logInfo(
      `Resolving Steam Cloud conflict: keeping ${resolve}`
    )
    try {
      return await runAurelia<AureliaCloudSyncResponse>(
        [
          'cloud',
          'sync',
          this.id,
          ...(direction ? [`--${direction}`] : []),
          '--resolve',
          resolve
        ],
        {
          abortId: `${this.id}-cloud-resolve`,
          logWriters: logWriter ? [logWriter] : []
        }
      )
    } catch (error) {
      logWarning(
        [
          `Failed to resolve Steam Cloud conflict for ${this.id}`,
          describeError(error)
        ],
        LogPrefix.Steam
      )
      return undefined
    }
  }

  async launch(
    logWriter: LogWriter,
    launchArguments?: LaunchOption
  ): Promise<boolean> {
    if (!isSteamSupported()) {
      logWarning(
        `Steam import is disabled, cannot launch ${this.id}`,
        LogPrefix.Steam
      )
      return false
    }

    const gameInfo = this.getGameInfo()
    if (!gameInfo.is_installed) {
      logError(
        `Cannot launch ${this.id}, game is not installed`,
        LogPrefix.Steam
      )
      return false
    }

    const isMacWindows = isMac && gameInfo.install.platform === 'windows'
    logInfo(
      `Launching ${gameInfo.title} (${this.id}) through ${
        isMacWindows ? 'Wine on macOS' : 'Aurelia'
      }`,
      LogPrefix.Steam
    )
    await logWriter.logInfo(
      `Launching ${gameInfo.title} through ${
        isMacWindows ? 'Wine on macOS' : 'Aurelia'
      }`
    )

    await this.applyPendingDlcChanges()

    const gameSettings = await this.getSettings()
    // Aurelia runs Proton itself: no umu
    const prep = await prepareLaunch(
      { ...gameSettings, steamRuntime: false },
      logWriter,
      gameInfo,
      !isMacWindows
    )
    if (!prep.success) {
      await logWriter.logError(['Launch aborted:', prep.failureReason])
      launchCleanup(prep.rpcClient)
      showDialogBoxModalAuto({
        title: t('box.error.launchAborted', 'Launch aborted'),
        message: prep.failureReason ?? '',
        type: 'ERROR'
      })
      return false
    }
    const wrappers = setupWrappers(
      gameSettings,
      prep.mangoHudCommand,
      prep.gameModeBin,
      prep.gameScopeCommand
    )

    const target = await this.resolveLaunchTarget(logWriter)
    const useWindowsSteam = isMacWindows && target?.steam_mode === 'wine'
    const useAureliaworks =
      isMacWindows && target?.steam_mode === 'aureliaworks'
    if (useWindowsSteam) {
      cancelSteamWineStop()
      macSteamRuntimeLaunches.add(this.id)
    } else {
      macSteamRuntimeLaunches.delete(this.id)
    }
    if (useAureliaworks) {
      macAureliaworksLaunches.add(this.id)
    } else {
      macAureliaworksLaunches.delete(this.id)
    }

    if (useWindowsSteam) {
      await logWriter.logInfo(
        'Launching with the Windows Steam runtime (in-Wine)'
      )
    } else if (useAureliaworks) {
      await logWriter.logInfo('Launching with aureliaworks (Windows Wine)')
    } else if (isMacWindows) {
      const winePrep = await prepareWineLaunch(this, logWriter)
      if (!winePrep.success) {
        const message =
          winePrep.failureReason ??
          t(
            'box.error.steam.wine-not-ready',
            'Wine is not configured correctly for this game.'
          )
        await logWriter.logError(['Launch aborted:', message])
        launchCleanup(prep.rpcClient)
        showDialogBoxModalAuto({
          title: t('box.error.launchAborted', 'Launch aborted'),
          message,
          type: 'ERROR'
        })
        return false
      }
    } else {
      const usesProton =
        isLinux &&
        (target ? target.platform === 'windows' : !gameInfo.is_linux_native)
      await this.applyLaunchOptions(
        gameSettings,
        wrappers,
        usesProton,
        logWriter
      )
      await this.applyPrefix(gameSettings, logWriter)
      await this.applyLinuxRuntime(
        gameSettings,
        gameInfo.install.platform === 'linux',
        logWriter
      )
      await this.keepAureliaFromSyncing(logWriter)
    }

    // Sync before starting a game
    const syncSaves = !isMacWindows && (await this.shouldAutoSyncSaves())
    if (syncSaves) {
      await this.syncCloudSaves('down', logWriter)
    } else if (isMacWindows) {
      await logWriter.logInfo(
        'Steam Cloud sync skipped for Windows games launched through Wine on macOS'
      )
    } else {
      await logWriter.logInfo('Steam Cloud sync skipped (disabled or offline)')
    }

    sendGameStatusUpdate({
      appName: this.id,
      runner: 'steam',
      status: 'playing'
    })

    // Host and in-Wine Steam own presence
    const hidePresence =
      !!gameSettings.offlineMode &&
      !useWindowsSteam &&
      target?.steam_mode !== 'host'
    if (gameSettings.offlineMode && !hidePresence) {
      await logWriter.logInfo(
        'Offline mode: Steam client owns presence, not changed'
      )
    }
    if (hidePresence) await enterOfflinePresence(logWriter)
    try {
      if (useWindowsSteam) {
        // Rendered by Aurelia's Windows Steam runtime in its own prefix. Per-game
        // launch options, wrappers and Wine settings cannot be applied until GPTK 4.
        const res = await libraryManagerMap['steam'].runRunnerCommand(
          [
            'play',
            this.id,
            '--platform',
            'windows',
            '--steam-mode',
            'wine',
            '--json'
          ],
          {
            abortId: this.id,
            logWriters: [logWriter]
          }
        )

        launchCleanup(prep.rpcClient)

        if (res.error && !res.error.includes('signal')) {
          logError(
            [
              `Failed to launch ${this.id} through the Windows Steam runtime`,
              res.error
            ],
            LogPrefix.Steam
          )
          await this.showLaunchFailure(res, logWriter)
          macSteamRuntimeLaunches.delete(this.id)
          scheduleSteamWineStop(() => macSteamRuntimeLaunches.size > 0)
          return false
        }
      } else if (useAureliaworks) {
        const playCommand = [
          'play',
          this.id,
          '--platform',
          'windows',
          '--steam-mode',
          'none'
        ]
        const wineVersion = gameSettings.wineVersion
        if (
          wineVersion?.bin &&
          (wineVersion.type === 'toolkit' ||
            wineVersion.type === 'wine' ||
            wineVersion.type === 'proton')
        ) {
          playCommand.push('--proton', wineVersion.bin)
        }
        playCommand.push('--json')
        const res = await libraryManagerMap['steam'].runRunnerCommand(
          playCommand,
          {
            abortId: this.id,
            logWriters: [logWriter]
          }
        )
        launchCleanup(prep.rpcClient)
        macAureliaworksLaunches.delete(this.id)
        if (res.error && !res.error.includes('signal')) {
          logError(
            [`Failed to launch ${this.id} through aureliaworks`, res.error],
            LogPrefix.Steam
          )
          await this.showLaunchFailure(res, logWriter)
          return false
        }
      } else if (isMacWindows) {
        let launched = false
        try {
          launched = await this.launchWindowsGameOnMac(
            gameInfo,
            gameSettings,
            launchArguments,
            wrappers,
            logWriter
          )
        } catch (error) {
          logError(
            [`Failed to launch ${this.id} through Wine on macOS`, error],
            LogPrefix.Steam
          )
          await logWriter.logError(['Launch aborted:', describeError(error)])
        } finally {
          launchCleanup(prep.rpcClient)
        }
        if (!launched) {
          return false
        }
      } else {
        const playCommand = ['play', this.id, '--json']
        const pushProton = async () => {
          const { wineVersion } = await this.getSettings()
          if (wineVersion?.type === 'proton' && wineVersion.bin) {
            playCommand.push('--proton', dirname(wineVersion.bin))
          }
        }

        if (target) {
          // Target flags pick build and Steam mode
          await logWriter.logInfo(`Launch target: ${target.id}`)
          playCommand.push(...(await this.applyPlatformPin(target, logWriter)))
          if (isLinux && target.platform === 'windows') {
            await pushProton()
          }
        } else {
          // Ignore on native Linux handling
          if (isLinux && !gameInfo.is_linux_native) {
            await pushProton()
          }
        }

        const launchOptionId = await this.resolveLaunchOptionId(
          launchArguments,
          logWriter
        )
        if (launchOptionId) {
          await logWriter.logInfo(`Launch option: ${launchOptionId}`)
          playCommand.push('--launch-option', launchOptionId)
        }

        const platformInstall = this.platformInstallTracker(
          gameInfo,
          'playing',
          logWriter
        )
        const res = await libraryManagerMap['steam'].runRunnerCommand(
          playCommand,
          {
            abortId: this.id,
            logWriters: [logWriter],
            onOutput: platformInstall.onOutput
          }
        )
        await platformInstall.settle()

        launchCleanup(prep.rpcClient)

        if (res.error && !res.error.includes('signal')) {
          logError(
            [`Failed to launch ${this.id} through Aurelia`, res.error],
            LogPrefix.Steam
          )
          await this.showLaunchFailure(res, logWriter)
          return false
        }
        await this.reportForcedSteam(res.stdout, logWriter)
      }
    } finally {
      if (hidePresence) await leaveOfflinePresence()
    }

    macSteamRuntimeLaunches.delete(this.id)
    macAureliaworksLaunches.delete(this.id)
    if (useWindowsSteam) {
      scheduleSteamWineStop(() => macSteamRuntimeLaunches.size > 0)
    }

    // Sync after game stopped
    if (syncSaves && isOnline()) {
      await this.syncCloudSaves('up', logWriter)
    }

    // The pre-launch update tracking
    try {
      await libraryManagerMap['steam'].refresh()
      sendFrontendMessage('refreshLibrary', 'steam')
    } catch (error) {
      logWarning(
        [`Failed to refresh Steam library after ${this.id} stopped`, error],
        LogPrefix.Steam
      )
    }

    logInfo(`${gameInfo.title} (${this.id}) has stopped`, LogPrefix.Steam)
    return true
  }

  async moveInstall(
    newInstallPath: string,
    options?: { restartSteam?: boolean; unify?: MoveUnify }
  ): Promise<InstallResult> {
    if (!isSteamSupported()) {
      return { status: 'error', error: STEAM_UNSUPPORTED }
    }

    const gameInfo = this.getGameInfo()
    logInfo(
      `Moving ${gameInfo.title} (${this.id}) to ${newInstallPath}`,
      LogPrefix.Steam
    )

    // Aurelia moves between Steam libraries only.
    if (!newInstallPath) {
      return {
        status: 'error',
        error: t(
          'box.error.steam-move-no-library',
          'Choose a Steam library folder to move the game to.'
        )
      }
    }

    // Clear progress left from an earlier install, so the page shows
    // "Preparing" until the copy reports its own.
    sendProgressUpdate({
      appName: this.id,
      runner: 'steam',
      status: 'moving',
      progress: { eta: '' }
    })

    let warnings: string[] = []
    // A duplicate install comes back as an error the caller turns into a question.
    const result = await this.runStreamingCommand(
      [
        'move',
        this.id,
        newInstallPath,
        // Aurelia stops Steam and starts it again afterwards.
        ...(options?.restartSteam ? ['--restart-steam'] : []),
        // Which copy wins when the game is installed in both libraries.
        ...(options?.unify ? [`--unify=${options.unify}`] : [])
      ],
      'moving',
      'update',
      (moved) => {
        warnings = (moved as AureliaMoveResult | null)?.warnings ?? []
      }
    )

    if (result.status === 'done') {
      await libraryManagerMap['steam'].refresh()
      sendFrontendMessage('refreshLibrary', 'steam')
      // E.g. a library that cannot hold symlinks keeps the Proton prefix elsewhere.
      if (warnings.length) {
        logWarning(
          [`Moved ${this.id} with warnings:`, ...warnings],
          LogPrefix.Steam
        )
        // Frontend shows them.
        return { ...result, warnings }
      }
    }
    if (result.status === 'error' && isSteamRunningError(result.error)) {
      return { status: 'error', error: steamRunningMessage() }
    }
    return result
  }

  async repair(): Promise<ExecResult> {
    if (!isSteamSupported()) {
      return { stdout: '', stderr: STEAM_UNSUPPORTED }
    }
    const result = await this.runStreamingCommand(
      ['verify', this.id],
      'repairing',
      'repair'
    )
    return {
      stdout: result.status === 'done' ? 'verified' : '',
      stderr: result.error ?? ''
    }
  }

  async syncSaves(arg: string, path: string): Promise<CloudSyncResult> {
    const result: CloudSyncResult = {
      appName: this.id,
      runner: 'steam',
      state: 'failed',
      output: ''
    }

    if (!isSteamSupported()) {
      return { ...result, reason: 'not-supported' }
    }
    if (this.isMacWindowsBuild()) {
      return {
        ...result,
        reason: 'not-supported',
        output:
          'Steam Cloud sync is not available for Windows games on macOS yet'
      }
    }
    const direction = syncDirectionFromArg(arg)
    const directionFlag = direction ? [`--${direction}`] : []
    const pathArg = path ? ['--path', path] : []
    // Saves live in the chosen prefix
    await this.applyPrefix(await this.getSettings())
    markCloudSyncing(this.id)
    try {
      let syncResult = await runAurelia<AureliaCloudSyncResponse>([
        'cloud',
        'sync',
        this.id,
        ...directionFlag,
        ...pathArg
      ])
      if (syncResult?.status === 'conflicts' && syncResult.conflicts?.length) {
        // Never widen the requested direction
        syncResult =
          (await this.resolveCloudConflicts(
            syncResult.conflicts,
            undefined,
            direction
          )) ?? syncResult
        recordCloudSyncResult(this.id, syncResult)
        return {
          ...result,
          state: 'ok',
          output: 'Steam Cloud conflict resolved'
        }
      }
      recordCloudSyncResult(this.id, syncResult)
      if (syncResult?.failed?.length || syncResult?.skipped?.length) {
        const failed = syncResult.failed?.length ?? 0
        const skipped = syncResult.skipped?.length ?? 0
        logWarning(
          `Steam Cloud sync for ${this.id} was incomplete: ${failed} failed, ${skipped} unplaceable`,
          LogPrefix.Steam
        )
        return {
          ...result,
          state: 'incomplete',
          output: 'Steam Cloud sync incomplete — some saves are missing'
        }
      }
      return { ...result, state: 'ok', output: 'Steam Cloud sync finished' }
    } catch (error) {
      const message = describeError(error)
      recordCloudSyncError(this.id, message)
      logError(
        [`Failed to sync Steam Cloud saves for ${this.id}`, message],
        LogPrefix.Steam
      )
      return { ...result, reason: 'provider-error', output: message }
    }
  }

  async uninstall({ deleteFiles }: RemoveArgs): Promise<ExecResult> {
    if (!isSteamSupported()) {
      logWarning(
        `Steam import is disabled, cannot uninstall ${this.id}`,
        LogPrefix.Steam
      )
      return { stdout: '', stderr: STEAM_UNSUPPORTED }
    }

    const gameInfo = this.getGameInfo()
    logInfo(`Uninstalling ${gameInfo.title} (${this.id})`, LogPrefix.Steam)

    // `deleteFiles` here means "remove the Wine prefix/compat data".
    const args = [
      'uninstall',
      this.id,
      ...(deleteFiles ? ['--delete-prefix'] : [])
    ]
    const run = async (extra: string[]) =>
      runAureliaCommand([...args, ...extra, '--json'], { fullOutput: true })
    try {
      // Running Steam would restore the files.
      let res = await run(['--restart-steam'])
      // Older Aurelia lacks the flag.
      if (res.stderr.includes("unexpected argument '--restart-steam'")) {
        res = await run([])
      }
      parseAureliaJson(res)
    } catch (error) {
      const message = isSteamRunningError(error)
        ? steamRunningMessage()
        : describeError(error)
      logError([`Failed to uninstall ${this.id}`, message], LogPrefix.Steam)
      showDialogBoxModalAuto({
        title: t('box.error.title', 'Error'),
        message,
        type: 'ERROR'
      })
      // Caller reports the failure.
      throw new Error(message)
    }

    this.invalidateExtraInfoCache()
    await removeShortcutsUtil(this)
    libraryManagerMap['steam'].installState(this.id, false)
    await libraryManagerMap['steam'].refresh()

    logInfo(
      `Steam finished uninstalling ${gameInfo.title} (${this.id})`,
      LogPrefix.Steam
    )
    return { stdout: '', stderr: '' }
  }

  async update(updateOverwrites?: {
    language?: string
  }): Promise<InstallResult> {
    if (!isSteamSupported()) {
      return { status: 'error', error: STEAM_UNSUPPORTED }
    }
    const language = updateOverwrites?.language
    if (isSteamLanguageName(language)) {
      return this.setLanguage(language)
    }
    const result = await this.runStreamingCommand(
      ['update', this.id],
      'updating',
      'update'
    )
    if (result.status === 'done') {
      this.invalidateExtraInfoCache()
      await libraryManagerMap['steam'].refresh()
    }
    return result
  }

  /** Swaps the language depots, DLC included. */
  private async setLanguage(language: string): Promise<InstallResult> {
    const gameInfo = this.getGameInfo()
    logInfo(
      `Switching ${gameInfo.title} (${this.id}) to ${language}`,
      LogPrefix.Steam
    )
    const result = await this.runStreamingCommand(
      ['set-language', this.id, language],
      'updating',
      'update'
    )
    if (result.status === 'done') {
      libraryManagerMap['steam'].forgetInstallInfo(this.id)
      await libraryManagerMap['steam'].refresh()
      return result
    }
    if (result.status === 'error') {
      const error = isSteamRunningError(result.error)
        ? steamRunningMessage()
        : result.error ||
          t(
            'box.error.steam.language-change-unknown',
            'Aurelia gave no reason. The Steam log has details.'
          )
      showDialogBoxModalAuto({
        title: t(
          'box.error.steam.language-change',
          'Could not change the language of {{game}}',
          { game: gameInfo.title }
        ),
        message: error,
        type: 'ERROR'
      })
      return { status: 'error', error }
    }
    return result
  }

  async forceUninstall(): Promise<void> {
    await removeShortcutsUtil(this)
    libraryManagerMap['steam'].installState(this.id, false)
    sendFrontendMessage('refreshLibrary', 'steam')
  }

  async stop(): Promise<void> {
    if (!isSteamSupported()) {
      return
    }
    const gameInfo = this.getGameInfo()
    logInfo(`Stopping ${gameInfo.title} (${this.id})`, LogPrefix.Steam)
    if (this.isMacWindowsBuild()) {
      const gameSettings = await this.getSettings()
      cancelSteamWineStop()
      const stopWine = macAureliaworksLaunches.has(this.id)
        ? runAurelia(['stop', this.id])
        : macSteamRuntimeLaunches.has(this.id)
          ? runAurelia(['steam-wine', 'stop'])
          : gameSettings.wineVersion.type === 'crossover'
            ? runWineCommand({
                gameSettings,
                commandParts: ['wineboot', '-k'],
                wait: true,
                protonVerb: 'run'
              })
            : shutdownWine(gameSettings)
      const results = await Promise.allSettled([this.stopDownload(), stopWine])
      for (const result of results) {
        if (result.status === 'rejected') {
          logWarning(
            [`Failed to stop ${this.id}`, describeError(result.reason)],
            LogPrefix.Steam
          )
        }
      }
      return
    }
    // This is invoked both to stop a running game and a download
    const results = await Promise.allSettled([
      this.stopDownload(),
      runAurelia(['stop', this.id])
    ])
    for (const result of results) {
      if (result.status === 'rejected') {
        logWarning(
          [`Failed to stop ${this.id}`, describeError(result.reason)],
          LogPrefix.Steam
        )
      }
    }
  }

  /** Whether Aurelia's backlog matches this install. */
  private async canResumeInstall(
    libraryRoot: string | undefined,
    platform: string | undefined
  ): Promise<boolean> {
    const entry = await getSteamBacklogEntry(this.id)
    if (!entry) return false
    const sameLibrary =
      !libraryRoot ||
      normalize(entry.library ?? '').replace(/[/\\]+$/, '') ===
        normalize(libraryRoot).replace(/[/\\]+$/, '')
    const samePlatform = !platform || entry.platform === platform
    if (sameLibrary && samePlatform) {
      logInfo(
        `Resuming ${this.id} from the Steam install backlog (${entry.state})`,
        LogPrefix.Steam
      )
      return true
    }
    return false
  }

  /** Pause or stop this game's download. */
  private async stopDownload(): Promise<unknown> {
    // Lazy: the queue imports the store managers.
    const { isPaused } = await import('backend/downloadmanager/downloadqueue')
    if (!isPaused()) {
      return runAurelia(['install', 'stop', this.id])
    }
    try {
      // Keeps Aurelia's backlog state `paused`.
      return await runAurelia(['install', 'pause', this.id])
    } catch {
      // Older Aurelia has no `pause`.
      return runAurelia(['install', 'stop', this.id])
    }
  }

  async isGameAvailable(): Promise<boolean> {
    if (!isSteamSupported()) {
      return false
    }

    // ignore unknown ids.
    const info = libraryManagerMap['steam'].getGameInfo(this.id)
    if (!info) {
      return false
    }
    return Boolean(
      info.is_installed &&
      info.install?.install_path &&
      existsSync(info.install.install_path)
    )
  }
}
