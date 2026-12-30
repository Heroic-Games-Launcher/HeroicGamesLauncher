import {
  CallRunnerOptions,
  DlcCatalogEntry,
  ExecResult,
  GameInfo,
  InstallInfo,
  InstalledInfo,
  InstallPlatform,
  LaunchOption
} from 'common/types'
import { SteamDLCInfo, SteamInstallInfo } from 'common/types/steam'
import { LibraryManager, RunnerBackupPaths } from 'common/types/game_manager'
import {
  getRunnerLogWriter,
  logDebug,
  logError,
  logInfo,
  logWarning,
  LogPrefix
} from 'backend/logger'
import { getFileSize } from 'backend/utils'
import { sendFrontendMessage } from 'backend/ipc'
import {
  configStore,
  libraryStore,
  installedGamesStore,
  installInfoStore
} from './electronStores'
import { isOnline, runOnceWhenOnline } from 'backend/online_monitor'
import {
  aureliaBinaryStamp,
  runAurelia,
  runAureliaCommand,
  getSteamLibraryPath,
  getSteamInstallLibraries
} from './aurelia'
import {
  aureliaPlatform,
  currentOsList,
  describeError,
  installedPlatformFor,
  isLibraryApp,
  isSteamSupported,
  platformArgs,
  steamCall,
  STEAM_UNSUPPORTED,
  reportSteamRunning
} from './utils'
import type { SteamInstallLibrary } from 'common/types/steam'
import { join } from 'path'
import SteamGame from './games'
import { dryRunLanguages } from './languages'
import { dryRunDlcs } from './install_dlcs'
import { withLinuxRuntimeEvents } from './linux_runtime'
import {
  notifyRecentGamesChanged,
  tagRecentGames
} from 'backend/recent_games/recent_games'
import type {
  AureliaLibraryGame,
  AureliaDlcResponse,
  AureliaLaunchOptionsResponse,
  AureliaDryRunResponse
} from './aurelia_types'
import { recoverOfflinePresence } from './offline_presence'

const library: Map<string, GameInfo> = new Map()

/** Whether a `list` entry is a usable game. */
function isLibraryGame(game: unknown): game is AureliaLibraryGame {
  return (
    typeof game === 'object' &&
    game !== null &&
    Number.isInteger((game as AureliaLibraryGame).app_id)
  )
}
const installedGames: Map<string, InstalledInfo> = new Map()

/**
 * Steam library manager.
 */
export default class SteamLibraryManager implements LibraryManager {
  async init(): Promise<void> {
    if (!isSteamSupported()) return
    await this.refresh()
    // Heroic quit mid offline game
    void recoverOfflinePresence()
    // Offline start keeps the cache
    if (!isOnline()) runOnceWhenOnline(async () => this.refresh())
  }

  getGame(id: string): SteamGame {
    return new SteamGame(id)
  }

  async runRunnerCommand(
    commandParts: string[],
    options?: CallRunnerOptions
  ): Promise<ExecResult> {
    return runAureliaCommand(
      commandParts,
      withLinuxRuntimeEvents(commandParts, options)
    )
  }

  async refresh(): Promise<ExecResult | null> {
    if (!isSteamSupported()) {
      return { stdout: '', stderr: STEAM_UNSUPPORTED }
    }

    // Tag before a clear loses ids
    await tagRecentGames(
      'steam',
      new Set(libraryStore.get('games', []).map((game) => game.app_name))
    )

    // Logged out: no Steam entries
    if (!configStore.get('isLoggedIn', false)) {
      library.clear()
      installedGames.clear()
      libraryStore.set('games', [])
      installedGamesStore.set('installed', [])
      await notifyRecentGamesChanged()
      return { stdout: 'Not logged in to Steam', stderr: '' }
    }
    // Offline: keep the cached list
    if (!isOnline()) {
      logInfo('Offline, keeping the cached Steam library', LogPrefix.Steam)
      return { stdout: 'Offline, using cached library', stderr: '' }
    }

    logInfo('Refreshing Steam library', LogPrefix.Steam)

    let games: unknown
    try {
      games = await runAurelia(['list'])
    } catch (error) {
      logError(
        ['Unable to list Steam games', describeError(error)],
        LogPrefix.Steam
      )
      return { stdout: '', stderr: 'Unable to list Steam games' }
    }
    if (!Array.isArray(games)) {
      logError(
        'Unable to list Steam games: aurelia list returned no game list',
        LogPrefix.Steam
      )
      return { stdout: '', stderr: 'Unable to list Steam games' }
    }
    // Hidden unless "Hidden" filter ticked
    const licenseOnly = await this.listLicenseOnlyGames()
    // No session: `list` has no owned entries and `--license` fails
    if (
      !licenseOnly.length &&
      (games as Partial<AureliaLibraryGame>[]).every(
        (game) => game?.is_owned === false && !game.is_family_shared
      )
    ) {
      logError(
        'Unable to list Steam games: aurelia list returned no owned games',
        LogPrefix.Steam
      )
      return { stdout: '', stderr: 'Unable to list Steam games' }
    }

    // No await until the stores are written: getGameInfo reloads while empty
    library.clear()
    installedGames.clear()

    let skipped = 0
    for (const game of games as Partial<AureliaLibraryGame>[]) {
      if (!isLibraryGame(game)) {
        skipped++
        continue
      }
      if (!isLibraryApp(game)) continue
      this.addGame(game)
    }
    for (const game of licenseOnly) {
      if (!library.has(String(game.app_id))) this.addGame(game, true)
    }

    installedGamesStore.set('installed', Array.from(installedGames.values()))
    libraryStore.set('games', Array.from(library.values()))
    await tagRecentGames('steam', new Set(library.keys()))
    await notifyRecentGamesChanged()

    const logLines = Array.from(library.values()).map(
      (game) =>
        `* ${game.title} (App name: ${game.app_name})${
          game.is_installed ? ' - Installed' : ''
        }`
    )
    const sortedTitles = logLines.sort((a, b) =>
      a.toLowerCase().localeCompare(b.toLowerCase())
    )
    const logContent = `Games List:\n${sortedTitles.join('\n')}\n\nTotal: ${
      logLines.length
    }\n`
    void getRunnerLogWriter('steam').logInfo(logContent)

    if (skipped) {
      logError(
        `Skipped ${skipped} Steam list entries without an app id`,
        LogPrefix.Steam
      )
    }
    logInfo(`Found ${library.size} Steam games`, LogPrefix.Steam)

    return { stdout: 'Library refreshed', stderr: '' }
  }

  /** Stores and pushes one `list` entry. */
  private addGame(game: AureliaLibraryGame, licenseOnly = false): void {
    const appId = String(game.app_id)
    const info = this.steamToUnifiedInfo(game)

    // The game is only shown via Steam Family sharing when the user doesn't
    // own a license for it themselves.
    if (game.is_family_shared) {
      info.isFamilyShare = true
    }
    if (licenseOnly) {
      info.licenseOnly = true
    }

    if (game.type === 'Removed') {
      info.storeStatus = 'removed'
    } else if (game.type === 'Delisted') {
      info.storeStatus = 'delisted'
    }

    if (game.is_installed && game.install_path) {
      const installed = this.toInstalledInfo(appId, game)
      info.is_installed = true
      info.install = installed
      installedGames.set(appId, installed)
    }

    library.set(appId, info)
    sendFrontendMessage('pushGameToLibrary', info)
  }

  /** Licensed games `GetOwnedGames` may skip. */
  private async listLicenseOnlyGames(): Promise<AureliaLibraryGame[]> {
    try {
      const games = await runAurelia<unknown>([
        'list',
        '--license',
        '--filter',
        'Game;Delisted;Removed'
      ])
      if (!Array.isArray(games)) return []
      // Filter also admits removed DLC
      return games.filter(
        (game): game is AureliaLibraryGame =>
          isLibraryGame(game) && game.pics_type?.toLowerCase() === 'game'
      )
    } catch (error) {
      logWarning(
        ['Unable to list licensed Steam games', describeError(error)],
        LogPrefix.Steam
      )
      return []
    }
  }

  /**
   * Builds Heroic's `InstalledInfo`
   */
  private toInstalledInfo(
    appId: string,
    game: AureliaLibraryGame
  ): InstalledInfo {
    return {
      executable: '',
      install_path: game.install_path ?? '',
      install_size: getFileSize(game.size_on_disk ?? 0),
      install_size_bytes: game.size_on_disk ?? 0,
      is_dlc: false,
      version: '',
      platform: installedPlatformFor(game.platform),
      appName: appId,
      branch: game.active_branch
    }
  }

  steamToUnifiedInfo(game: AureliaLibraryGame): GameInfo {
    const appId = String(game.app_id)
    const assets = game.assets ?? {}
    return {
      runner: 'steam',
      app_name: appId,
      title: game.name || appId,
      art_cover: assets.header ?? '',
      art_square: assets.capsule ?? '',
      art_background: assets.hero ?? '',
      store_url: game.store_url,
      folder_name: game.name || appId,
      install: {},
      is_installed: false,
      // Offline launches show Heroic's warning
      canRunOffline: false,
      // Aurelia installs the Windows depots and runs them
      is_mac_native: game.platform === 'macos',
      is_linux_native: game.platform === 'linux'
    }
  }

  getGameInfo(appName: string): GameInfo | undefined {
    if (!library.size) {
      const installed = installedGamesStore.get('installed', [])
      const games = libraryStore.get('games', [])
      for (const info of Array.isArray(installed) ? installed : []) {
        if (info?.appName) installedGames.set(info.appName, info)
      }
      for (const game of Array.isArray(games) ? games : []) {
        if (!game?.app_name) continue
        const installedInfo = installedGames.get(game.app_name)
        game.is_installed = !!installedInfo
        game.install = installedInfo ?? {}
        library.set(game.app_name, game)
      }
    }
    return library.get(appName)
  }

  /**
   * Lists a Steam game's DLC with whether the user owns each one and whether its
   * files are installed, via `aurelia dlc <id>`.
   * `noCache` makes Aurelia skip its DLC cache (fresh ownership).
   */
  // Every DLC, as catalog entries
  async getDlcCatalog(appId: string): Promise<DlcCatalogEntry[]> {
    const dlcs = await this.getDLCInfo(appId).catch(() => [])
    return dlcs.map((dlc) => ({
      app_name: dlc.appId,
      title: dlc.title,
      imageUrl: dlc.imageUrl || undefined,
      imageFallbackUrl: dlc.imageFallbackUrl || undefined,
      storeUrl: dlc.storeUrl || undefined
    }))
  }

  async getDLCInfo(appId: string, noCache = false): Promise<SteamDLCInfo[]> {
    return steamCall(
      async () => {
        const response = await runAurelia<AureliaDlcResponse>([
          'dlc',
          appId,
          ...(noCache ? ['--no-cache'] : [])
        ])
        const dlcs: SteamDLCInfo[] = (response.dlc ?? []).map((dlc) => ({
          appId: String(dlc.app_id),
          title: dlc.name || `DLC ${dlc.app_id}`,
          owned: !!dlc.owned,
          installed: !!dlc.installed,
          disabled: !!dlc.disabled,
          imageUrl: dlc.image_url ?? '',
          imageFallbackUrl: dlc.image_fallback_url ?? '',
          storeUrl: dlc.store_url ?? ''
        }))

        // Installed first, then owned-but-not-installed, then not owned;
        // alphabetical within each group.
        const rank = (dlc: SteamDLCInfo) =>
          dlc.installed ? 0 : dlc.owned ? 1 : 2
        dlcs.sort((a, b) => rank(a) - rank(b) || (a.title < b.title ? -1 : 1))
        return dlcs
      },
      {
        fallback: [],
        failure: `Unable to get Steam DLC for ${appId}`,
        report: { appId, data: 'dlc' },
        level: 'warning'
      }
    )
  }

  async getInstallInfo(
    appName: string,
    platform: InstallPlatform,
    // Aurelia's dry-run has no branch/build selection, so the options are unused.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    options?: { branch?: string; build?: string; lang?: string }
  ): Promise<InstallInfo | undefined> {
    if (!isSteamSupported()) {
      return undefined
    }

    // Key the cache by platform
    const cacheKey = `${appName}_${String(platform).toLowerCase()}`
    const cache = installInfoStore.get(cacheKey)
    // Refetch after Aurelia changes
    const stamp = aureliaBinaryStamp()
    if (cache && cache.manifest && cache.aurelia === stamp) {
      logDebug('Using cached Steam install info', LogPrefix.Steam)
      return cache
    }

    const game = this.getGameInfo(appName)
    return steamCall<InstallInfo | undefined>(
      async () => {
        // PICS size estimate, no files fetched.
        const dryRun = await runAurelia<AureliaDryRunResponse>([
          'install',
          appName,
          '--dry-run',
          ...platformArgs(platform)
        ])

        const launchOptions = await this.fetchLaunchOptions(appName, platform)
        const libraryPath = await getSteamLibraryPath()
        const installPath = libraryPath
          ? join(libraryPath, 'steamapps', 'common')
          : ''

        const info: SteamInstallInfo = {
          manifest: {
            download_size: dryRun.download_size,
            disk_size: dryRun.disk_size,
            ...(dryRun.base ? { base: dryRun.base } : {}),
            ...dryRunLanguages(dryRun)
          },
          game: {
            id: appName,
            version: '',
            path: installPath,
            app_name: appName,
            cloud_saves_supported: false,
            external_activation: '',
            is_dlc: false,
            launch_options: launchOptions,
            owned_dlc: dryRunDlcs(dryRun),
            platform_versions: {},
            title: game?.title ?? appName
          },
          aurelia: stamp
        }
        installInfoStore.set(cacheKey, info)
        return info
      },
      {
        fallback: undefined,
        failure: `Unable to get Steam install info for ${appName}`,
        report: { appId: appName, data: 'installInfo' }
      }
    )
  }

  async listUpdateableGames(): Promise<string[]> {
    return steamCall(
      async () => {
        // `--check-updates` is required
        const games = await runAurelia<AureliaLibraryGame[]>([
          'list',
          '-i',
          '--check-updates'
        ])
        const updates = games
          .filter((game) => isLibraryApp(game) && game.update_available)
          .map((game) => String(game.app_id))
        if (updates.length) {
          logInfo(
            ['Found', `${updates.length}`, 'Steam games to update'],
            LogPrefix.Steam
          )
        }
        return updates
      },
      { fallback: [], failure: 'Unable to list updateable Steam games' }
    )
  }

  async changeGameInstallPath(appName: string, newPath: string): Promise<void> {
    return steamCall(
      async () => {
        // `relink` points Steam/Aurelia at an existing install at `newPath`
        // without moving any files.
        await runAurelia(['relink', appName, newPath]).catch((error) => {
          reportSteamRunning(error)
          throw error
        })
        await this.refresh()
        sendFrontendMessage('refreshLibrary', 'steam')
      },
      {
        fallback: undefined,
        failure: `Unable to relink Steam game ${appName}`
      }
    )
  }

  changeVersionPinnedStatus(): void {
    logWarning(
      'changeVersionPinnedStatus not implemented on Steam Library Manager',
      LogPrefix.Steam
    )
  }

  installState(appName: string, state: boolean): void {
    if (state) {
      return
    }

    installedGames.delete(appName)

    const stored = installedGamesStore.get('installed', [])
    const filtered = stored.filter((value) => value.appName !== appName)
    if (filtered.length !== stored.length) {
      installedGamesStore.set('installed', filtered)
    }

    const cached = this.getGameInfo(appName)
    if (cached) {
      cached.is_installed = false
      cached.install = {}
      sendFrontendMessage('pushGameToLibrary', cached)
    }
  }

  /** Drops cached dry-runs, e.g. after installing. */
  forgetInstallInfo(appName: string): void {
    for (const platform of ['windows', 'linux', 'mac', 'osx']) {
      installInfoStore.delete(`${appName}_${platform}`)
    }
  }

  async markInstalled(appName: string): Promise<void> {
    const marked = await steamCall<
      | { installPath: string; platform: InstallPlatform; size: number }
      | undefined
    >(
      async () => {
        // `list -i` reports installed games with their full install info
        const games = await runAurelia<AureliaLibraryGame[]>(['list', '-i'])
        const game = games.find((value) => String(value.app_id) === appName)
        if (!game?.is_installed || !game.install_path) return undefined
        return {
          installPath: game.install_path,
          platform: installedPlatformFor(game.platform),
          size: game.size_on_disk ?? 0
        }
      },
      {
        fallback: undefined,
        failure: `Unable to mark ${appName} as installed`,
        level: 'warning'
      }
    )
    if (!marked) return
    // Installed language changed
    this.forgetInstallInfo(appName)

    const installed: InstalledInfo = {
      executable: '',
      install_path: marked.installPath,
      install_size: getFileSize(marked.size),
      install_size_bytes: marked.size,
      is_dlc: false,
      version: '',
      platform: marked.platform,
      appName
    }
    // Loads installedGames first, else the write drops other installs
    const cached = this.getGameInfo(appName)
    installedGames.set(appName, installed)
    installedGamesStore.set('installed', Array.from(installedGames.values()))

    if (cached) {
      cached.is_installed = true
      cached.install = installed
      sendFrontendMessage('pushGameToLibrary', cached)
    }
  }

  /**
   * Lists the Steam library folders (one per drive/location) a game can be
   * installed into, with each drive's free space. Backs the install dialog's
   * drive-selection dropdown.
   */
  async getInstallLibraries(
    platform?: InstallPlatform
  ): Promise<SteamInstallLibrary[]> {
    if (!isSteamSupported()) {
      return []
    }
    return getSteamInstallLibraries(platform)
  }

  async getLaunchOptions(appName: string): Promise<LaunchOption[]> {
    if (!this.getGameInfo(appName)?.is_installed) {
      return []
    }
    const platform = await this.getGame(appName).getLaunchPlatform()
    return this.fetchLaunchOptions(appName, platform)
  }

  /**
   * Launch options for one platform.
   */
  private async fetchLaunchOptions(
    appName: string,
    platform: string
  ): Promise<LaunchOption[]> {
    const osList = aureliaPlatform(platform) ?? currentOsList
    return steamCall<LaunchOption[]>(
      async () => {
        const response = await runAurelia<AureliaLaunchOptionsResponse>([
          'launch-options',
          appName
        ])
        return (
          (response.launch_options ?? [])
            // Aurelia lists every platform's options
            .filter(
              (option) =>
                !option.oslist || option.oslist.toLowerCase().includes(osList)
            )
            .map((option) => ({
              type: 'basic',
              name:
                option.description ||
                option.executable ||
                `Option ${option.id}`,
              parameters: option.arguments ?? '',
              steamLaunchId: String(option.id)
            }))
        )
      },
      {
        fallback: [],
        failure: `Unable to get Steam launch options for ${appName}`,
        report: { appId: appName, data: 'launchOptions' },
        level: 'warning'
      }
    )
  }

  getBackupPaths(): RunnerBackupPaths {
    // Steam accounts and installs are owned by the Steam client, so there is
    // nothing Heroic-specific to carry between machines.
    return {
      credentials: [],
      libraryCache: []
    }
  }
}
