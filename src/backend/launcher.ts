import {
  CallRunnerOptions,
  GameInfo,
  Runner,
  EnviromentVariable,
  WrapperEnv,
  WrapperVariable,
  ExecResult,
  LaunchPreperationResult,
  RpcClient,
  WineInstallation,
  WineCommandArgs,
  GameSettings,
  LaunchParams,
  StatusPromise
} from 'common/types'
// This handles launching games, prefix creation etc..

import i18next from 'i18next'
import { existsSync, mkdirSync } from 'graceful-fs'
import { join, dirname, isAbsolute } from 'path'

import {
  constructAndUpdateRPC,
  isEpicServiceOffline,
  quoteIfNecessary,
  errorHandler,
  removeQuoteIfNecessary,
  memoryLog,
  sendGameStatusUpdate,
  checkWineBeforeLaunch,
  isMacSonomaOrHigher,
  askForceUninstall,
  getGame
} from './utils'
import {
  createGameLogWriter,
  getRunnerLogWriter,
  logDebug,
  logError,
  logInfo,
  LogPrefix,
  logWarning
} from './logger'
import { GlobalConfig } from './config'
import { DXVK, runWineCommandOnGame, Winetricks } from './tools'
import gogSetup from './storeManagers/gog/setup'
import nileSetup from './storeManagers/nile/setup'
import { spawn, spawnSync } from 'child_process'
import shlex from 'shlex'
import { isOnline } from './online_monitor'
import { showDialogBoxModalAuto } from './dialog/dialog'
import { legendarySetup } from './storeManagers/legendary/setup'
import { libraryManagerMap } from 'backend/storeManagers'
import { readFileSync, writeFileSync } from 'fs'
import { LegendaryCommand } from './storeManagers/legendary/commands'
import { searchForExecutableOnPath } from './utils/os/path'
import {
  createAbortController,
  deleteAbortController
} from './utils/aborthandler/aborthandler'
import { download, isInstalled } from './wine/runtimes/runtimes'
import { getMainWindow } from './main_window'
import { sendFrontendMessage } from './ipc'
import { getUmuPath, isUmuSupported } from './utils/compatibility_layers'
import {
  extractWinePath,
  extractWinePaths
} from './cloud_saves/wine_path_output'
import { copyFile } from 'fs/promises'
import { app, powerSaveBlocker } from 'electron'
import gogPresence from './storeManagers/gog/presence'
import { addRecentGame } from './recent_games/recent_games'
import { tsStore } from './constants/key_value_stores'
import {
  defaultUmuPath,
  sharedWinePrefix,
  flatpakHome,
  galaxyCommunicationExePath,
  gamesConfigPath,
  runtimePath,
  userHome
} from './constants/paths'
import {
  isCLINoGui,
  isLinux,
  isMac,
  isSteamDeckGameMode,
  isWindows,
  isIntelMac,
  isSteamDeck,
  isFlatpak,
  flatpakRuntimeVersion
} from './constants/environment'
import { formatSystemInfo, getSystemInfo } from './utils/systeminfo'
import { gameAnticheatInfo } from './anticheat/utils'

import type { PartialDeep } from 'type-fest'
import type LogWriter from './logger/log_writer'
import { isEnabled } from './storeManagers/legendary/eos_overlay/eos_overlay'
import { stopAureliaDaemonOnExit } from './storeManagers/steam/aurelia'
import { Game } from 'common/types/game_manager'
import { getKnownFixesFor } from './known_fixes/utils'
import {
  chainWineCommands,
  getWinePrefixRoot,
  isRegistryStringSet
} from './utils/wine_prefix'

let powerDisplayId: number | null

const launchEventCallback: (args: LaunchParams) => StatusPromise = async ({
  appName,
  launchArguments,
  runner,
  skipVersionCheck,
  args
}) => {
  const game = libraryManagerMap[runner].getGame(appName)
  const gameInfo = game.getGameInfo()

  if (
    gameInfo.install.install_path &&
    !existsSync(gameInfo.install.install_path)
  ) {
    await askForceUninstall(game)

    sendGameStatusUpdate({
      appName,
      runner,
      status: 'done'
    })

    return { status: 'abort' }
  }

  const gameSettings = await game.getSettings()
  let { savesPath, gogSaves = [] } = gameSettings
  // Steam syncs inside its own launch
  const autoSyncSaves = runner !== 'steam' && gameSettings.autoSyncSaves

  const refreshSavePaths = async () => {
    const { refreshSavePathsIfConfigurationChanged } =
      await import('./save_sync')
    if (await refreshSavePathsIfConfigurationChanged(appName, runner)) {
      const updated = await game.getSettings()
      savesPath = updated.savesPath
      gogSaves = updated.gogSaves ?? []
    }
  }

  if (!launchArguments && gameSettings.lastUsedLaunchOption) {
    launchArguments = gameSettings.lastUsedLaunchOption
  }

  const { title } = gameInfo

  const { minimizeOnLaunch, noTrayIcon } = GlobalConfig.get().getSettings()

  const startPlayingDate = new Date()

  if (!tsStore.has(appName)) {
    tsStore.set(`${appName}.firstPlayed`, startPlayingDate.toISOString())
  }

  logInfo(`Launching ${title} (${appName})`, LogPrefix.Backend)

  if (autoSyncSaves && isOnline()) {
    await refreshSavePaths()

    sendGameStatusUpdate({
      appName,
      runner,
      status: 'syncing-saves'
    })
    logInfo(`Downloading saves for ${title}`, LogPrefix.Backend)
    try {
      const result = await game.syncSaves('--skip-upload', savesPath, gogSaves)
      if (result.state === 'ok') {
        logInfo(`Saves for ${title} downloaded`, LogPrefix.Backend)
      } else {
        logWarning(
          `Could not download saves for ${title}: ${result.state}${result.reason ? ` (${result.reason})` : ''}`,
          LogPrefix.Backend
        )
      }
    } catch (error) {
      logError(
        `Error while downloading saves for ${title}. ${error}`,
        LogPrefix.Backend
      )
    }
  }

  sendGameStatusUpdate({
    appName,
    runner,
    status: 'launching'
  })

  const mainWindow = getMainWindow()
  if (minimizeOnLaunch && !noTrayIcon && mainWindow?.isVisible()) {
    mainWindow.hide()
  }

  // Prevent display from sleep
  if (!powerDisplayId) {
    logInfo('Preventing display from sleep', LogPrefix.Backend)
    powerDisplayId = powerSaveBlocker.start('prevent-display-sleep')
  }

  const logWriter = await createGameLogWriter(appName, runner)

  if (!gameSettings.verboseLogs) {
    await logWriter.logWarning('IMPORTANT: Logs are disabled', {
      forceLog: true
    })
    await logWriter.logWarning(
      "Enable verbose logs in Game's settings > Advanced tab > 'Enable verbose logs' before reporting an issue.",
      { forceLog: true }
    )
  }

  const isNative = game.isNative()

  // check if isNative, if not, check if wine is valid
  if (!isNative) {
    const isWineOkToLaunch = await checkWineBeforeLaunch(
      gameInfo,
      gameSettings,
      logWriter
    )

    if (!isWineOkToLaunch) {
      logError(
        `Was not possible to launch using ${gameSettings.wineVersion.name}`,
        LogPrefix.Backend
      )

      sendGameStatusUpdate({
        appName,
        runner,
        status: 'done'
      })

      await logWriter.close()

      return { status: 'error' }
    }
  }

  await runBeforeLaunchScript(gameInfo, gameSettings, logWriter)

  sendGameStatusUpdate({
    appName,
    runner,
    status: 'launching'
  })

  const command = game.launch(
    logWriter,
    launchArguments,
    args,
    skipVersionCheck
  )

  if (runner === 'gog') {
    gogPresence.setCurrentGame(appName)
    await gogPresence.setPresence()
  }

  let launchErrorMsg: string | undefined = undefined

  const launchResult = await command
    .catch(async (exception) => {
      logError(exception, LogPrefix.Backend)
      await logWriter.logError([
        `An exception occurred when launching the game:`
      ])
      await logWriter.logError(exception)
      launchErrorMsg =
        exception instanceof Error ? exception.message : String(exception)

      return false
    })
    .finally(async () => {
      await runAfterLaunchScript(gameInfo, gameSettings, logWriter)
      await logWriter.close()
    })

  if (runner === 'gog') {
    gogPresence.setCurrentGame('')
    await gogPresence.setPresence()
  }
  // Stop display sleep blocker
  if (powerDisplayId !== null && powerDisplayId !== undefined) {
    logInfo('Stopping Display Power Saver Blocker', LogPrefix.Backend)
    powerSaveBlocker.stop(powerDisplayId)
    powerDisplayId = null
  }

  // Update playtime and last played date
  const finishedPlayingDate = new Date()
  tsStore.set(`${appName}.lastPlayed`, finishedPlayingDate.toISOString())
  // Playtime of this session in minutes
  const sessionPlaytime =
    (finishedPlayingDate.getTime() - startPlayingDate.getTime()) / 1000 / 60
  const totalPlaytime =
    sessionPlaytime + tsStore.get(`${appName}.totalPlayed`, 0)
  tsStore.set(`${appName}.totalPlayed`, Math.floor(totalPlaytime))

  const { disablePlaytimeSync } = GlobalConfig.get().getSettings()
  if (!disablePlaytimeSync) {
    if (runner === 'gog') {
      await libraryManagerMap['gog']
        .getGame(appName)
        .updateGOGPlaytime(startPlayingDate, finishedPlayingDate)
    } else if (runner === 'legendary') {
      await libraryManagerMap['legendary']
        .getGame(appName)
        .updateEpicPlaytime(startPlayingDate, finishedPlayingDate)
    }
  } else if (runner === 'gog' || runner === 'legendary') {
    logWarning(
      'Posting playtime session to server skipped - playtime sync disabled',
      { prefix: LogPrefix.Backend }
    )
  }
  await addRecentGame(gameInfo)

  if (autoSyncSaves && isOnline()) {
    await refreshSavePaths()

    sendGameStatusUpdate({
      appName,
      runner,
      status: 'done'
    })

    sendGameStatusUpdate({
      appName,
      runner,
      status: 'syncing-saves'
    })

    logInfo(`Uploading saves for ${title}`, LogPrefix.Backend)
    try {
      const result = await game.syncSaves(
        '--skip-download',
        savesPath,
        gogSaves
      )
      if (result.state === 'ok') {
        logInfo(`Saves uploaded for ${title}`, LogPrefix.Backend)
      } else {
        logWarning(
          `Could not upload saves for ${title}: ${result.state}${result.reason ? ` (${result.reason})` : ''}`,
          LogPrefix.Backend
        )
      }
    } catch (error) {
      logError(
        `Error uploading saves for ${title}. Error: ${error}`,
        LogPrefix.Backend
      )
    }
  }

  sendGameStatusUpdate({
    appName,
    runner,
    status: 'done'
  })

  // Exit if we've been launched without UI
  if (isCLINoGui) {
    await stopAureliaDaemonOnExit()
    app.exit()
  }

  return { status: launchResult ? 'done' : 'error', error: launchErrorMsg }
}

function filterGameSettingsForLog(
  originalSettings: GameSettings,
  notNative: boolean
): PartialDeep<GameSettings> {
  const gameSettings: PartialDeep<GameSettings> =
    structuredClone(originalSettings)

  // if this is visible, it means verboseLogs is true, no need to print it
  delete gameSettings.verboseLogs

  // remove gamescope settings if it's disabled
  if (gameSettings.gamescope) {
    if (!gameSettings.gamescope.enableLimiter) {
      delete gameSettings.gamescope.fpsLimiter
      delete gameSettings.gamescope.fpsLimiterNoFocus
    }
    if (!gameSettings.gamescope.enableUpscaling) {
      delete gameSettings.gamescope.upscaleMethod
      delete gameSettings.gamescope.upscaleHeight
      delete gameSettings.gamescope.upscaleWidth
      delete gameSettings.gamescope.gameHeight
      delete gameSettings.gamescope.gameWidth
      delete gameSettings.gamescope.windowType
    }
  }

  // remove settings that are not used on Linux
  if (isLinux) {
    delete gameSettings.enableMsync
    delete gameSettings.wineCrossoverBottle
    delete gameSettings.advertiseAvxForRosetta

    if (notNative) {
      delete gameSettings.steamRuntime
      const wineVersion = gameSettings.wineVersion
      if (wineVersion) {
        if (wineVersion.type === 'proton') {
          delete gameSettings.autoInstallDxvk
          delete gameSettings.autoInstallVkd3d
        }
      }

      if (isSteamDeck) {
        delete gameSettings.autoInstallDxvkNvapi
      }
    } else {
      // remove settings that are not used on native Linux games
      delete gameSettings.wineVersion
      delete gameSettings.winePrefix
      delete gameSettings.autoInstallDxvk
      delete gameSettings.autoInstallDxvkNvapi
      delete gameSettings.autoInstallVkd3d
      delete gameSettings.enableFsync
      delete gameSettings.enableEsync
      delete gameSettings.enableFSR
      delete gameSettings.enableWineWayland
      delete gameSettings.enableHDR
      delete gameSettings.enableWoW64
      delete gameSettings.showFps
      delete gameSettings.enableDXVKFpsLimit
      delete gameSettings.eacRuntime
      delete gameSettings.battlEyeRuntime
      delete gameSettings.useGameMode
    }
  }

  // remove settings that are not used on Mac
  if (isMac) {
    delete gameSettings.useGameMode
    delete gameSettings.gamescope
    delete gameSettings.nvidiaPrime
    delete gameSettings.battlEyeRuntime
    delete gameSettings.eacRuntime
    delete gameSettings.enableFSR
    delete gameSettings.enableWineWayland
    delete gameSettings.enableHDR
    delete gameSettings.enableWoW64
    delete gameSettings.showMangohud
    delete gameSettings.disableUMU
    delete gameSettings.steamRuntime
    delete gameSettings.enableFsync

    if (notNative) {
      const wineType = gameSettings.wineVersion
      delete gameSettings.preferSystemLibs
      delete gameSettings.autoInstallVkd3d
      delete gameSettings.autoInstallDxvkNvapi
      if (wineType) {
        if (wineType.type === 'wine') {
          delete gameSettings.wineCrossoverBottle
          delete gameSettings.advertiseAvxForRosetta
          if (wineType.name?.includes('DXMT')) {
            delete gameSettings.autoInstallDxvk
          }
        }

        if (wineType.type === 'toolkit') {
          delete gameSettings.autoInstallDxvk
          delete gameSettings.wineCrossoverBottle
        }

        if (wineType.type === 'crossover') {
          delete gameSettings.autoInstallDxvk
          delete gameSettings.winePrefix
        }
      }
    } else {
      // remove settings that are not used on native Mac games
      delete gameSettings.enableDXVKFpsLimit
      delete gameSettings.wineVersion
      delete gameSettings.winePrefix
      delete gameSettings.wineCrossoverBottle
      delete gameSettings.advertiseAvxForRosetta
      delete gameSettings.autoInstallDxvk
      delete gameSettings.autoInstallDxvkNvapi
      delete gameSettings.autoInstallVkd3d
    }
  }

  // remove settings that are not used on Windows
  if (isWindows) {
    delete gameSettings.enableMsync
    delete gameSettings.enableFSR
    delete gameSettings.enableEsync
    delete gameSettings.enableFsync
    delete gameSettings.enableWineWayland
    delete gameSettings.enableHDR
    delete gameSettings.enableWoW64
    delete gameSettings.enableDXVKFpsLimit
    delete gameSettings.DXVKFpsCap
    delete gameSettings.autoInstallDxvk
    delete gameSettings.autoInstallDxvkNvapi
    delete gameSettings.autoInstallVkd3d
    delete gameSettings.gamescope
    delete gameSettings.useGameMode
    delete gameSettings.showMangohud
    delete gameSettings.showFps
    delete gameSettings.preferSystemLibs
    delete gameSettings.wineCrossoverBottle
    delete gameSettings.winePrefix
    delete gameSettings.wineVersion
    delete gameSettings.battlEyeRuntime
    delete gameSettings.eacRuntime
    delete gameSettings.nvidiaPrime
    delete gameSettings.disableUMU
    delete gameSettings.advertiseAvxForRosetta
    delete gameSettings.steamRuntime
  }

  return gameSettings
}

async function prepareLaunch(
  gameSettings: GameSettings,
  logWriter: LogWriter,
  gameInfo: GameInfo,
  isNative: boolean
): Promise<LaunchPreperationResult> {
  const globalSettings = GlobalConfig.get().getSettings()

  let offlineMode = gameSettings.offlineMode || !isOnline()

  if (!offlineMode && gameInfo.runner === 'legendary') {
    offlineMode = await isEpicServiceOffline()
  }

  // Check if the game needs an internet connection
  if (!gameInfo.canRunOffline && offlineMode) {
    logWriter.logWarning(
      'Offline Mode is on but the game does not allow offline mode explicitly.'
    )
  }

  // Update Discord RPC if enabled
  let rpcClient = undefined
  if (globalSettings.discordRPC) {
    rpcClient = constructAndUpdateRPC(gameInfo)
  }

  await logWriter.logInfo([
    'Launching',
    `"${gameInfo.title}" (${gameInfo.runner})`
  ])
  const native = libraryManagerMap[gameInfo.runner]
    .getGame(gameInfo.app_name)
    .isNative()
  await logWriter.logInfo(['Native?', native])

  const isThirdPartyManagedApp = gameInfo && !!gameInfo.thirdPartyManagedApp

  if (isThirdPartyManagedApp) {
    if (!isWindows) {
      let prefixOrBottleFolder: string | null = gameSettings.winePrefix
      if (isMac && gameSettings.wineVersion.type === 'crossover') {
        prefixOrBottleFolder = await getCrossoverBottleFolder(gameSettings)
      }
      if (prefixOrBottleFolder)
        await logWriter.logInfo(['Installed in:', prefixOrBottleFolder])
    }

    await logWriter.logInfo([
      'Managed by a third-party app:',
      gameInfo.thirdPartyManagedApp,
      '\n\n'
    ])
  } else {
    const installPath =
      gameInfo.runner === 'sideload'
        ? gameInfo.folder_name
        : gameInfo.install.install_path

    await logWriter.logInfo(['Installed in:', installPath, '\n\n'])
  }

  await logWriter.logInfo([
    'System Info:',
    getSystemInfo()
      .then(formatSystemInfo)
      .then((s) => `\n${s}\n\n`)
  ])

  await logWriter.logInfo([
    'Game Settings:',
    filterGameSettingsForLog(gameSettings, !native),
    '\n',
    `Stored at: ${join(gamesConfigPath, gameInfo.app_name + '.json')}`,
    '\n\n'
  ])

  const acInfoPromise = gameAnticheatInfo(gameInfo.namespace)
  logWriter.logInfo(
    acInfoPromise.then((info) =>
      info?.status ? `Anticheat Status: ${info.status}` : ''
    )
  )
  logWriter.logInfo([
    acInfoPromise.then((info) =>
      info?.anticheats ? `Anticheats: ${info.anticheats}\n\n` : ''
    )
  ])

  const knownFixes = getKnownFixesFor(gameInfo.app_name, gameInfo.runner)
  if (knownFixes && knownFixes.wikiLink) {
    logWriter.logInfo(`Wiki Link, read this: ${knownFixes.wikiLink}\n\n`)
  }

  // If we're not on Linux, we can return here
  if (!isLinux) {
    return { success: true, rpcClient, offlineMode }
  }

  // Figure out where MangoHud/GameMode/Gamescope are located, if they're enabled
  let mangoHudCommand: string[] = []
  let gameModeBin: string | null = null
  const gameScopeCommand: string[] = []
  if (gameSettings.showMangohud && !isSteamDeckGameMode) {
    const mangoHudBin = await searchForExecutableOnPath('mangohud')
    if (!mangoHudBin) {
      let reason =
        'Mangohud is enabled, but `mangohud` executable could not be found on $PATH'
      if (isFlatpak) {
        reason = `${reason}. Make sure to install Mangohud's flatpak package with runtime ${flatpakRuntimeVersion} and restart Heroic.`
      }
      logWarning(reason)
    } else {
      mangoHudCommand = [mangoHudBin, '--dlsym']
    }
  }

  if (gameSettings.useGameMode) {
    gameModeBin = await searchForExecutableOnPath('gamemoderun')
    if (!gameModeBin) {
      return {
        success: false,
        failureReason:
          'GameMode is enabled, but `gamemoderun` executable could not be found on $PATH'
      }
    }
  }

  const gamescopeSettings = gameSettings.gamescope
  const wantsGamescope =
    gamescopeSettings &&
    (gamescopeSettings.enableLimiter ||
      gamescopeSettings.enableUpscaling ||
      gamescopeSettings.enableForceGrabCursor ||
      gamescopeSettings.enableHDR ||
      gamescopeSettings.enableAdaptiveSync ||
      !!gamescopeSettings.additionalOptions?.trim())

  if (wantsGamescope && !isSteamDeckGameMode) {
    const gameScopeBin = await searchForExecutableOnPath('gamescope')
    if (!gameScopeBin) {
      let warningMessage =
        'Gamescope is enabled, but `gamescope` executable could not be found on $PATH'
      if (isFlatpak) {
        warningMessage = `${warningMessage}. Make sure to install Gamescope's flatpak package with runtime ${flatpakRuntimeVersion}`
      }

      logWarning(warningMessage)
    } else {
      // Gamescope does not provide a version option and they changed
      // cli options on version 3.12. So we do what lutris does.
      let oldVersion = true // < 3.12
      const { stderr } = spawnSync(gameScopeBin, ['--help'], {
        encoding: 'utf-8'
      })
      if (stderr && stderr.includes('-F, --filter')) {
        oldVersion = false
      }

      gameScopeCommand.push(gameScopeBin)

      if (gamescopeSettings.enableUpscaling) {
        // game res
        if (gamescopeSettings.gameWidth) {
          gameScopeCommand.push('-w', gamescopeSettings.gameWidth)
        }
        if (gamescopeSettings.gameHeight) {
          gameScopeCommand.push('-h', gamescopeSettings.gameHeight)
        }

        // gamescope res
        if (gamescopeSettings.upscaleWidth) {
          gameScopeCommand.push('-W', gamescopeSettings.upscaleWidth)
        }
        if (gamescopeSettings.upscaleHeight) {
          gameScopeCommand.push('-H', gamescopeSettings.upscaleHeight)
        }

        // upscale method
        if (gamescopeSettings.upscaleMethod === 'fsr') {
          if (oldVersion) gameScopeCommand.push('-U')
          else gameScopeCommand.push('-F', 'fsr')
        }
        if (gamescopeSettings.upscaleMethod === 'nis') {
          if (oldVersion) gameScopeCommand.push('-Y')
          else gameScopeCommand.push('-F', 'nis')
        }
        if (gamescopeSettings.upscaleMethod === 'integer') {
          if (oldVersion) gameScopeCommand.push('-i')
          else gameScopeCommand.push('-S', 'integer')
        }
        // didn't find stretch in old version
        if (gamescopeSettings.upscaleMethod === 'stretch' && !oldVersion) {
          gameScopeCommand.push('-S', 'stretch')
        }

        // window type
        if (gamescopeSettings.windowType === 'fullscreen') {
          gameScopeCommand.push('-f')
        }
        if (gamescopeSettings.windowType === 'borderless') {
          gameScopeCommand.push('-b')
        }
      }

      if (gamescopeSettings.enableLimiter) {
        if (gamescopeSettings.fpsLimiter) {
          gameScopeCommand.push('-r', gamescopeSettings.fpsLimiter)
        }
        if (gamescopeSettings.fpsLimiterNoFocus) {
          gameScopeCommand.push('-o', gamescopeSettings.fpsLimiterNoFocus)
        }
      }

      if (gamescopeSettings.enableForceGrabCursor) {
        gameScopeCommand.push('--force-grab-cursor')
      }

      if (gamescopeSettings.enableHDR && !oldVersion) {
        gameScopeCommand.push('--hdr-enabled')
      }

      if (gamescopeSettings.enableAdaptiveSync && !oldVersion) {
        gameScopeCommand.push('--adaptive-sync')
      }

      if (gameSettings.showMangohud) {
        gameScopeCommand.push('--mangoapp')
      }

      gameScopeCommand.push(
        ...shlex.split(gamescopeSettings.additionalOptions ?? '')
      )

      // Note: needs to be the last option
      gameScopeCommand.push('--')
    }
  }

  let steamRuntime = undefined
  const useUmu =
    (!isNative && (await isUmuSupported(gameSettings, false))) ||
    (isNative && gameSettings.steamRuntime)

  if (useUmu) {
    let umuPath = await getUmuPath()
    let umuAvailable = existsSync(umuPath)

    // When online, let isInstalled() check whether a Heroic-managed runtime
    // needs a refresh. Offline it cannot verify the version and returns false,
    // so the local file check above is what keeps an installed UMU usable.
    if (umuAvailable && !offlineMode && umuPath === defaultUmuPath) {
      umuAvailable = await isInstalled('umu')
    }

    if (!umuAvailable && !offlineMode) {
      const downloaded = await download('umu')
      if (downloaded) {
        umuPath = await getUmuPath()
      }
      umuAvailable = existsSync(umuPath)
    }

    if (umuAvailable) {
      steamRuntime = [umuPath]
    } else {
      logWarning(
        'UMU runtime is not available and could not be downloaded. Launching without UMU.',
        LogPrefix.Backend
      )
    }
  }

  return {
    success: true,
    rpcClient,
    mangoHudCommand,
    gameModeBin: gameModeBin ?? undefined,
    gameScopeCommand,
    steamRuntime,
    offlineMode
  }
}

// Use Crossover's verbose output to extract the path of the game's configured bottle
async function getCrossoverBottleFolder(gameSettings: GameSettings) {
  const command = runWineCommand({
    commandParts: [
      '--bottle',
      gameSettings.wineCrossoverBottle,
      '--verbose', // so it prints the WINEPREFIX env value
      'whoami' // using whoami because we have to call a command
    ],
    gameSettings,
    skipPrefixCheckIKnowWhatImDoing: true
  })

  return command
    .then((result) => {
      // match the `WINEPREFIX = .....` line to extract the bottle folder
      const match = result.stderr.match(/WINEPREFIX = "(.*)"\n/)
      if (match) return match[1]

      return null
    })
    .catch(() => {
      return null
    })
}

async function prepareWineLaunch(
  game: Game,
  logWriter: LogWriter
): Promise<{
  success: boolean
  failureReason?: string
  envVars?: Record<string, string>
}> {
  const gameInfo = game.getGameInfo()

  const gameSettings = await game.getSettings()

  if (!(await validWine(gameSettings.wineVersion))) {
    const defaultWine = GlobalConfig.get().getSettings().wineVersion
    // now check if the default wine is valid as well
    if (!(await validWine(defaultWine))) {
      return { success: false }
    }
  }

  // Verify that the CrossOver bottle exists
  if (isMac && gameSettings.wineVersion.type === 'crossover') {
    const bottleExists = existsSync(
      join(
        userHome,
        'Library/Application Support/CrossOver/Bottles',
        gameSettings.wineCrossoverBottle,
        'cxbottle.conf'
      )
    )
    if (!bottleExists) {
      showDialogBoxModalAuto({
        title: i18next.t(
          'box.error.cx-bottle-not-found.title',
          'CrossOver bottle not found'
        ),
        message: i18next.t(
          'box.error.cx-bottle-not-found.message',
          `The CrossOver bottle "{{bottle_name}}" does not exist, can't launch!`,
          { bottle_name: gameSettings.wineCrossoverBottle }
        ),
        type: 'ERROR'
      })
      return {
        success: false,
        failureReason: `CrossOver bottle "${gameSettings.wineCrossoverBottle}" does not exist`
      }
    }
  }

  logWriter.logInfo(
    Winetricks.listInstalled(game).then((installedPackages) => {
      const packagesString = installedPackages.join(', ')
      return `Winetricks packages: ${packagesString}\n\n`
    })
  )

  // We only want to log this for legendary on Linux
  // On windows, the overlay is installed globally
  // On mac, the overlay doesn't work
  if (gameInfo.runner === 'legendary' && isLinux) {
    const checkEOSOverlayStatusPromise = isEnabled(gameInfo.app_name)

    // The first time a game runs, the overlay is not enabled yet at this point
    void logWriter.logInfo(
      checkEOSOverlayStatusPromise.then(
        (enabled) => `EOS Overlay: ${enabled ? 'Enabled' : 'Not enabled'}`
      )
    )
  }

  if (gameSettings.offlineMode && !gameInfo.canRunOffline) {
    void logWriter.logWarning(
      "Warning: 'offlineMode' is turned on but the game does not support offline mode. Disable 'offlineMode' in the game's settings."
    )
  }

  await verifyWinePrefix(gameSettings)
  const experimentalFeatures =
    GlobalConfig.get().getSettings().experimentalFeatures

  let hasUpdated = false

  let prefixOrBottleFolder: string | null = gameSettings.winePrefix
  if (isMac && gameSettings.wineVersion.type === 'crossover') {
    prefixOrBottleFolder = await getCrossoverBottleFolder(gameSettings)
  }

  // we check this because if the Crossover's bottle is not configured
  // properly, this path will be null
  if (prefixOrBottleFolder) {
    const appsNamesPath = join(prefixOrBottleFolder, 'installed_games')
    if (!existsSync(appsNamesPath)) {
      mkdirSync(prefixOrBottleFolder, { recursive: true })
      writeFileSync(appsNamesPath, JSON.stringify([gameInfo.app_name]), 'utf-8')
      hasUpdated = true
    } else {
      const installedGames: string[] = JSON.parse(
        readFileSync(appsNamesPath, 'utf-8')
      )
      if (!installedGames.includes(gameInfo.app_name)) {
        installedGames.push(gameInfo.app_name)
        writeFileSync(appsNamesPath, JSON.stringify(installedGames), 'utf-8')
        hasUpdated = true
      }
    }
  }

  if (hasUpdated) {
    logInfo(
      ['Created/Updated Wineprefix at', gameSettings.winePrefix],
      LogPrefix.Backend
    )
    if (gameInfo.runner === 'gog') {
      await gogSetup(gameInfo.app_name)
      sendFrontendMessage('gameStatusUpdate', {
        appName: gameInfo.app_name,
        runner: 'gog',
        status: 'launching'
      })
    }
    if (gameInfo.runner === 'nile') {
      await nileSetup(gameInfo.app_name)
    }
    if (gameInfo.runner === 'legendary') {
      await legendarySetup(gameInfo.app_name, logWriter)
    }

    await installFixes(gameInfo.app_name, gameInfo.runner)
  }

  try {
    if (
      gameInfo.runner === 'gog' &&
      experimentalFeatures?.cometSupport !== false
    ) {
      // Every Wine command boots a whole Wine/Proton instance (several
      // seconds with umu), so work out the paths ourselves when we can
      const prefixRoot = getWinePrefixRoot(gameSettings)
      const galaxyCommWinePath =
        'C:\\ProgramData\\GOG.com\\Galaxy\\redists\\GalaxyCommunication.exe'
      const communicationDest = prefixRoot
        ? join(
            prefixRoot,
            'drive_c',
            'ProgramData',
            'GOG.com',
            'Galaxy',
            'redists',
            'GalaxyCommunication.exe'
          )
        : await getWinePath({
            path: galaxyCommWinePath,
            gameSettings,
            variant: 'unix'
          })

      const setupCommands: string[][] = []
      if (!existsSync(communicationDest)) {
        mkdirSync(dirname(communicationDest), { recursive: true })
        await copyFile(galaxyCommunicationExePath, communicationDest)
        setupCommands.push([
          'sc',
          'create',
          'GalaxyCommunication',
          `binpath=${galaxyCommWinePath}`
        ])
      }
      const galaxyClientPath = 'C:\\Program Files\\GOG Galaxy'
      const galaxyClientRegistered =
        prefixRoot !== null &&
        (await isRegistryStringSet(
          join(prefixRoot, 'system.reg'),
          'Software\\Wow6432Node\\GOG.com\\GalaxyClient\\paths',
          'client',
          galaxyClientPath
        ))
      if (galaxyClientRegistered) {
        logDebug(
          'GOG Galaxy client path already registered, skipping reg add',
          LogPrefix.Backend
        )
      } else {
        setupCommands.push([
          'reg',
          'add',
          'HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\GalaxyClient\\paths',
          '/v',
          'client',
          '/t',
          'REG_SZ',
          '/d',
          galaxyClientPath,
          '/f'
        ])
      }
      if (setupCommands.length) {
        await runWineCommand({
          commandParts: chainWineCommands(setupCommands),
          gameSettings,
          protonVerb: 'run'
        })
      }
    }
  } catch (err) {
    logError([
      'Failed to install GalaxyCommunication dummy into the prefix:',
      err
    ])
  }

  // If DXVK/VKD3D installation is enabled, install it
  if (gameSettings.wineVersion.type === 'wine') {
    if (gameSettings.autoInstallDxvk) {
      await DXVK.installRemove(gameSettings, 'dxvk', 'backup')
    }
    if (isLinux && gameSettings.autoInstallDxvkNvapi) {
      await DXVK.installRemove(gameSettings, 'dxvk-nvapi', 'backup')
    }
    if (isLinux && gameSettings.autoInstallVkd3d) {
      await DXVK.installRemove(gameSettings, 'vkd3d', 'backup')
    }
  }

  if (
    gameSettings.eacRuntime &&
    isOnline() &&
    !(await isInstalled('eac_runtime'))
  ) {
    await download('eac_runtime')
  }

  if (
    gameSettings.battlEyeRuntime &&
    isOnline() &&
    !(await isInstalled('battleye_runtime'))
  ) {
    await download('battleye_runtime')
  }

  const envVars = setupWineEnvVars(gameSettings, gameInfo.folder_name)

  return { success: true, envVars: envVars }
}

async function installFixes(appName: string, runner: Runner) {
  const knownFixes = getKnownFixesFor(appName, runner)

  if (!knownFixes) return

  if (knownFixes.winetricks) {
    sendGameStatusUpdate({
      appName,
      runner: runner,
      status: 'winetricks'
    })

    for (const winetricksPackage of knownFixes.winetricks) {
      await Winetricks.install(runner, appName, winetricksPackage)
    }
  }

  if (knownFixes.runInPrefix) {
    const gameInfo = getGame(appName, runner).getGameInfo()

    sendGameStatusUpdate({
      appName,
      runner: runner,
      status: 'redist',
      context: 'FIXES'
    })

    for (const filePath of knownFixes.runInPrefix) {
      const fullPath = join(gameInfo.install.install_path!, filePath)
      await runWineCommandOnGame(runner, appName, {
        commandParts: [fullPath],
        wait: true,
        protonVerb: 'run'
      })
    }
  }
}

function getKnownFixesEnvVariables(
  appName: string,
  runner: Runner
): Record<string, string> {
  const knownFixes = getKnownFixesFor(appName, runner)
  const envVariables = knownFixes?.envVariables ?? {}

  return Object.fromEntries(
    Object.entries(envVariables).map(([key, value]) => [key, String(value)])
  )
}

/**
 * Maps general settings to environment variables
 * @param gameSettings The GameSettings to get the environment variables for
 * @returns A big string of environment variables, structured key=value
 */
function setupEnvVars(gameSettings: GameSettings, installPath?: string) {
  const ret: Record<string, string> = {}
  if (gameSettings.nvidiaPrime) {
    ret.DRI_PRIME = '1'
    ret.__NV_PRIME_RENDER_OFFLOAD = '1'
    ret.__GLX_VENDOR_LIBRARY_NAME = 'nvidia'
  }

  if (isMac && gameSettings.showFps) {
    ret.MTL_HUD_ENABLED = '1'
  }

  if (isLinux && installPath) {
    // Used by steam runtime to mount the game directory to the container
    ret.STEAM_COMPAT_INSTALL_PATH = installPath
  }

  if (isLinux && gameSettings.steamRuntime) {
    // Umu uses "PROTONPATH" to dictate the runtime to use
    ret.PROTONPATH = gameSettings.steamRuntime
  }

  if (gameSettings.enviromentOptions) {
    gameSettings.enviromentOptions.forEach((envEntry: EnviromentVariable) => {
      ret[envEntry.key] = removeQuoteIfNecessary(envEntry.value)
    })
  }

  // setup LD_PRELOAD if not defined
  // fixes the std::log_error for Fall Guys
  // thanks to https://github.com/Diyou
  if (!process.env.LD_PRELOAD && !ret.LD_PRELOAD) {
    ret.LD_PRELOAD = ''
  }

  return ret
}

/**
 * Maps launcher info to environment variables for consumption by wrappers
 * @param wrapperEnv The info to be added into the environment variables
 * @returns Environment variables
 */
function setupWrapperEnvVars(wrapperEnv: WrapperEnv) {
  const ret: Record<string, string> = {}

  ret.HEROIC_APP_NAME = wrapperEnv.appName
  ret.HEROIC_APP_RUNNER = wrapperEnv.appRunner
  ret.GAMEID = 'umu-0'

  switch (wrapperEnv.appRunner) {
    case 'gog':
      ret.HEROIC_APP_SOURCE = 'gog'
      ret.STORE = 'gog'
      break
    case 'legendary':
      ret.HEROIC_APP_SOURCE = 'epic'
      ret.STORE = 'egs'
      break
    case 'nile':
      ret.HEROIC_APP_SOURCE = 'amazon'
      ret.STORE = 'amazon'
      break
    case 'sideload':
      ret.HEROIC_APP_SOURCE = 'sideload'
      break
    case 'itchio':
      ret.HEROIC_APP_SOURCE = 'itchio'
      break
    case 'zoom':
      ret.HEROIC_APP_SOURCE = 'zoom'
      ret.STORE = 'zoomplatform'
      break
    case 'humble-bundle':
      ret.HEROIC_APP_SOURCE = 'humble-bundle'
      break
  }

  return ret
}

/**
 * Maps Wine-related settings to environment variables
 * @param gameSettings The GameSettings to get the environment variables for
 * @param gameId If Proton and the Steam Runtime are used, the SteamGameId variable will be set to `heroic-gameId` if it's unset
 * @returns A Record that can be passed to execAsync/spawn
 */
function setupWineEnvVars(gameSettings: GameSettings, gameId = '0') {
  const { wineVersion, winePrefix, wineCrossoverBottle } = gameSettings

  const ret: Record<string, string> = {}

  // Add WINEPREFIX / STEAM_COMPAT_DATA_PATH / CX_BOTTLE
  const steamInstallPath = join(flatpakHome, '.steam', 'steam')
  switch (wineVersion.type) {
    case 'wine': {
      ret.WINEPREFIX = winePrefix

      // Disable Winemenubuilder to not mess with file associations
      const wmbDisableString = 'winemenubuilder.exe=d'
      // If the user already set WINEDLLOVERRIDES, append to the end. A partial
      // config (a preset that was just created, for example) may not carry the
      // list at all, and that used to crash before the prefix existed.
      const dllOverridesVar = (gameSettings.enviromentOptions ?? []).find(
        ({ key }) => key.toLowerCase() === 'winedlloverrides'
      )
      if (dllOverridesVar) {
        ret[dllOverridesVar.key] =
          dllOverridesVar.value + ';' + wmbDisableString
      } else {
        ret.WINEDLLOVERRIDES = wmbDisableString
      }

      break
    }
    case 'proton':
      ret.STEAM_COMPAT_CLIENT_INSTALL_PATH = steamInstallPath
      ret.WINEPREFIX = winePrefix
      ret.STEAM_COMPAT_DATA_PATH = winePrefix
      ret.PROTONPATH = dirname(gameSettings.wineVersion.bin)
      break
    case 'crossover':
      ret.CX_BOTTLE = wineCrossoverBottle
      break
    case 'toolkit':
      ret.WINEPREFIX = winePrefix
      break
  }

  if (gameSettings.showFps) {
    if (isMac) ret.MTL_HUD_ENABLED = '1'
    else ret.DXVK_HUD = 'fps'
  }
  if (gameSettings.enableDXVKFpsLimit) {
    ret.DXVK_FRAME_RATE = gameSettings.DXVKFpsCap
  }
  if (gameSettings.enableFSR) {
    ret.WINE_FULLSCREEN_FSR = '1'
    ret.WINE_FULLSCREEN_FSR_STRENGTH =
      gameSettings.maxSharpness?.toString() || '2'
  } else {
    ret.WINE_FULLSCREEN_FSR = '0'
  }
  if (gameSettings.enableEsync && wineVersion.type !== 'proton') {
    ret.WINEESYNC = '1'
  }
  if (!gameSettings.enableEsync && wineVersion.type === 'proton') {
    ret.PROTON_NO_ESYNC = '1'
  }
  if (
    isMac &&
    (gameSettings.enableMsync || wineVersion.name.endsWith('-DXMT'))
  ) {
    ret.WINEMSYNC = '1'
    // This is to solve a problem with d3dmetal
    if (wineVersion.type === 'toolkit') {
      ret.WINEESYNC = '1'
    }
  }
  if (isLinux && gameSettings.enableFsync && wineVersion.type !== 'proton') {
    ret.WINEFSYNC = '1'
  }
  if (isLinux && !gameSettings.enableFsync && wineVersion.type === 'proton') {
    ret.PROTON_NO_FSYNC = '1'
  }
  if (isLinux && gameSettings.disableNTSync && wineVersion.type === 'proton') {
    if (/cachyos/i.test(wineVersion.name)) {
      ret.PROTON_USE_NTSYNC = '0'
    } else {
      ret.PROTON_NO_NTSYNC = '1'
    }
  }
  if (isLinux && gameSettings.enableWineWayland) {
    if (wineVersion.type === 'proton') {
      ret.PROTON_ENABLE_WAYLAND = '1'
    } else {
      ret.DISPLAY = ''
    }
  }
  if (isLinux) {
    const hdrMode =
      gameSettings.hdrMode ??
      (gameSettings.enableHDR === true
        ? 'force'
        : gameSettings.enableHDR === false
          ? 'off'
          : 'auto')
    if (hdrMode === 'off') {
      ret.DXVK_HDR = '0'
      ret.DXVK_NO_HDR = '1'
    } else if (hdrMode === 'force') {
      if (wineVersion.type === 'proton') {
        ret.PROTON_FORCE_HDR = '1'
        // Legacy alias used by older GE-Proton/Proton-CachyOS builds.
        ret.PROTON_ENABLE_HDR = '1'
      }
      ret.DXVK_HDR = '1'
    }
  }
  if (isLinux && gameSettings.enableWoW64) {
    if (wineVersion.type === 'proton') {
      ret.PROTON_USE_WOW64 = '1'
    } else {
      ret.WINEARCH = 'wow64'
    }
  }
  if (wineVersion.type === 'proton') {
    const nvapiMode = gameSettings.nvapiMode ?? 'auto'
    if (nvapiMode === 'off') {
      ret.PROTON_DISABLE_NVAPI = '1'
    } else {
      if (nvapiMode === 'force') {
        ret.PROTON_FORCE_NVAPI = '1'
      }
      if (gameSettings.autoInstallDxvkNvapi) {
        // Legacy aliases still needed by Proton < 9 and non-NVIDIA drivers.
        ret.PROTON_ENABLE_NVAPI = '1'
        ret.DXVK_NVAPI_ALLOW_OTHER_DRIVERS = '1'
      }
    }
    if (gameSettings.fsr4Upgrade) {
      ret.PROTON_FSR4_UPGRADE = '1'
    }
    if (gameSettings.dlssUpgrade) {
      ret.PROTON_DLSS_UPGRADE = '1'
      ret.PROTON_STREAMLINE_UPGRADE = '1'
    }
    if (gameSettings.useOptiScaler) {
      ret.PROTON_USE_OPTISCALER = '1'
    }
  }
  if (
    isLinux &&
    gameSettings.autoInstallDxvkNvapi &&
    wineVersion.type === 'wine'
  ) {
    ret.DXVK_ENABLE_NVAPI = '1'
    ret.DXVK_NVAPI_ALLOW_OTHER_DRIVERS = '1'
  }
  if (isLinux && gameSettings.eacRuntime) {
    ret.PROTON_EAC_RUNTIME = join(runtimePath, 'eac_runtime')
  }
  if (isLinux && gameSettings.battlEyeRuntime) {
    ret.PROTON_BATTLEYE_RUNTIME = join(runtimePath, 'battleye_runtime')
  }
  if (wineVersion.type === 'proton') {
    // If we don't set this, GE-Proton tries to guess the AppID from the prefix path, which doesn't work in our case
    ret.STEAM_COMPAT_APP_ID = process.env.STEAM_COMPAT_APP_ID || '0'
    ret.SteamAppId = process.env.SteamAppId || ret.STEAM_COMPAT_APP_ID
    // This sets the name of the log file given when setting PROTON_LOG=1
    ret.SteamGameId = process.env.SteamGameId || `heroic-${gameId}`
    ret.PROTON_LOG_DIR = flatpakHome
    if (gameSettings.disableProtonFixes) {
      ret.PROTONFIXES_DISABLE = '1'
    }
    // add back default wine/dxvk debug logging
    if (gameSettings?.verboseLogs) {
      const envOptions = gameSettings.enviromentOptions ?? []
      if (!envOptions.find((env) => env.key === 'WINEDEBUG'))
        ret.WINEDEBUG = '+fixme'
      if (!envOptions.find((env) => env.key === 'DXVK_LOG_LEVEL'))
        ret.DXVK_LOG_LEVEL = 'info'
      if (!envOptions.find((env) => env.key === 'VKD3D_DEBUG'))
        ret.VKD3D_DEBUG = 'fixme'
    }
  }
  if (!gameSettings.preferSystemLibs && wineVersion.type === 'wine') {
    // https://github.com/ValveSoftware/Proton/blob/4221d9ef07cc38209ff93dbbbca9473581a38255/proton#L1091-L1093
    if (!process.env.ORIG_LD_LIBRARY_PATH) {
      ret.ORIG_LD_LIBRARY_PATH = process.env.LD_LIBRARY_PATH ?? ''
    }

    const { lib32, lib } = wineVersion
    if (lib32 && lib) {
      // append wine libs at the beginning
      ret.LD_LIBRARY_PATH = [lib, lib32, process.env.LD_LIBRARY_PATH]
        .filter(Boolean)
        .join(':')

      // https://github.com/ValveSoftware/Proton/blob/4221d9ef07cc38209ff93dbbbca9473581a38255/proton#L1099
      // NOTE: Proton does not make sure that these folders exist first, I believe we should :^)
      const gstp_path_lib64 = join(lib, 'gstreamer-1.0')
      const gstp_path_lib32 = join(lib32, 'gstreamer-1.0')
      if (existsSync(gstp_path_lib64) && existsSync(gstp_path_lib32)) {
        ret.GST_PLUGIN_SYSTEM_PATH_1_0 = gstp_path_lib64 + ':' + gstp_path_lib32
      }

      // https://github.com/ValveSoftware/Proton/blob/4221d9ef07cc38209ff93dbbbca9473581a38255/proton#L1097
      const winedll_path_lib64 = join(lib, 'wine')
      const winedll_path_lib32 = join(lib32, 'wine')
      if (existsSync(winedll_path_lib64) && existsSync(winedll_path_lib32)) {
        ret.WINEDLLPATH = winedll_path_lib64 + ':' + winedll_path_lib32
      }
    } else {
      logError(
        [
          `Couldn't find all library folders of ${wineVersion.name}!`,
          `Missing ${lib32} and/or ${lib}!`,
          `Falling back to system libraries!`
        ].join('\n')
      )
    }
  }
  if (
    gameSettings.advertiseAvxForRosetta &&
    isMac &&
    wineVersion.type === 'toolkit'
  ) {
    ret.ROSETTA_ADVERTISE_AVX = '1'
  }
  // Workaround for Steam Input virtual gamepad not working for games launched through HGL from Steam
  // using deprecated WineGE/ProtonGE releases (<= 8.x) following SDL behavior change on version >= 2.30
  // (included with flatpak Freedesktop runtime 24.08 or newer)
  // https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/issues/4708
  // https://github.com/libsdl-org/SDL/issues/14410
  // https://gitlab.com/freedesktop-sdk/freedesktop-sdk/-/issues/1818
  if (
    isLinux &&
    /(GE|Wine|Proton)-(Proton[7-8]|[4-7].*-GE|GE-4.[0-9]*)/.test(
      wineVersion.name
    )
  ) {
    ret.SteamVirtualGamepadInfo = ''
    logWarning(
      `Deprecated Wine-GE/Proton-GE release (<= 8.x) detected. Applying workaround for Steam Input virtual gamepad detection.`
    )
  }
  return ret
}

// Heroic's own prefix and identity
const PROTON_LAUNCH_KEYS = [
  'STEAM_COMPAT_CLIENT_INSTALL_PATH',
  'WINEPREFIX',
  'STEAM_COMPAT_DATA_PATH',
  'PROTONPATH',
  'STEAM_COMPAT_APP_ID',
  'SteamAppId',
  'SteamGameId',
  'PROTON_LOG_DIR',
  'PROTON_EAC_RUNTIME',
  'PROTON_BATTLEYE_RUNTIME'
]

/** Proton tweaks for an external launcher. */
function setupProtonSettingsEnvVars(
  gameSettings: GameSettings
): Record<string, string> {
  const { wineVersion } = gameSettings
  const proton: WineInstallation =
    wineVersion?.type === 'proton'
      ? wineVersion
      : { bin: '', name: '', type: 'proton' }
  const env = setupWineEnvVars({ ...gameSettings, wineVersion: proton })
  for (const key of PROTON_LAUNCH_KEYS) delete env[key]
  return env
}

function setupWrappers(
  gameSettings: GameSettings,
  mangoHudCommand?: string[],
  gameModeBin?: string,
  gameScopeCommand?: string[],
  steamRuntime?: string[]
): Array<string> {
  const wrappers: string[] = []

  // let gamescope be first wrapper always
  if (gameScopeCommand) {
    wrappers.push(...gameScopeCommand)
  }

  if (gameSettings.wrapperOptions) {
    gameSettings.wrapperOptions.forEach((wrapperEntry: WrapperVariable) => {
      wrappers.push(wrapperEntry.exe)
      wrappers.push(...shlex.split(wrapperEntry.args ?? ''))
    })
  }
  if (mangoHudCommand && gameScopeCommand?.length === 0) {
    wrappers.push(...mangoHudCommand)
  }
  if (gameModeBin) {
    wrappers.push(gameModeBin)
  }
  if (steamRuntime) {
    wrappers.push(...steamRuntime)
  }
  return wrappers.filter((n) => n)
}

/**
 * Checks if the game's selected Wine version exists
 * @param wineVersion an object of type WineInstallation with binary path and name to check
 * @returns true if the wine version exists, false if it doesn't
 */
export async function validWine(
  wineVersion: WineInstallation
): Promise<boolean> {
  if (!wineVersion) {
    return false
  }

  logInfo(
    `Checking if wine version exists: ${wineVersion.name}`,
    LogPrefix.Backend
  )

  // verify if necessary binaries exist
  const { bin, wineserver, type } = wineVersion
  const necessary = type === 'wine' ? [bin, wineserver] : [bin]
  const haveAll = necessary.every((binary) => existsSync(binary as string))

  if (isMac && type === 'toolkit') {
    const isMacOSUpToDate = await isMacSonomaOrHigher()
    const isGPTKCompatible: boolean = isMacOSUpToDate && !isIntelMac
    if (!isGPTKCompatible) {
      return false
    }
  }

  // if wine version does not exist, use the default one
  if (!haveAll) {
    return false
  }

  return true
}

/**
 * Verifies that a Wineprefix exists by running 'wineboot --init'
 * @param gameSettings The settings of the game to verify the Wineprefix of
 * @returns stderr & stdout of 'wineboot --init'
 */
export async function verifyWinePrefix(
  settings: GameSettings
): Promise<{ res: ExecResult }> {
  const { winePrefix = sharedWinePrefix, wineVersion } = settings

  const isValidWine = await validWine(wineVersion)

  if (!isValidWine) {
    return { res: { stdout: '', stderr: '' } }
  }

  if (wineVersion.type === 'crossover') {
    return { res: { stdout: '', stderr: '' } }
  }

  if (!existsSync(winePrefix) && !(await isUmuSupported(settings))) {
    mkdirSync(winePrefix, { recursive: true })
  }

  // If the registry isn't available yet, things like DXVK installers might fail. So we have to wait on wineboot then
  const systemRegPath =
    wineVersion.type === 'proton'
      ? join(winePrefix, 'pfx', 'system.reg')
      : join(winePrefix, 'system.reg')
  const haveToWait = !existsSync(systemRegPath)

  const command = runWineCommand({
    commandParts: (await isUmuSupported(settings))
      ? ['createprefix']
      : ['wineboot', '--init'],
    wait: haveToWait,
    gameSettings: settings,
    protonVerb: 'run',
    skipPrefixCheckIKnowWhatImDoing: true
  })

  return command
    .then((result) => {
      return { res: result }
    })
    .catch((error) => {
      logError(['Unable to create Wineprefix: ', error], LogPrefix.Backend)
      throw error
    })
}

function launchCleanup(rpcClient?: RpcClient) {
  if (rpcClient) {
    rpcClient.destroy()
    logInfo('Stopped Discord Rich Presence', LogPrefix.Backend)
  }
}

async function runWineCommand({
  gameSettings,
  commandParts,
  wait,
  protonVerb = 'run',
  installFolderName,
  gameInstallPath,
  options,
  startFolder,
  skipPrefixCheckIKnowWhatImDoing = false,
  ignoreLogging = false
}: WineCommandArgs): Promise<{
  stderr: string
  stdout: string
  code?: number
}> {
  const settings = gameSettings
    ? gameSettings
    : GlobalConfig.get().getSettings()
  const { wineVersion, winePrefix } = settings

  if (!skipPrefixCheckIKnowWhatImDoing && wineVersion.type !== 'crossover') {
    let requiredPrefixFiles = [
      'dosdevices',
      'drive_c',
      'system.reg',
      'user.reg',
      'userdef.reg'
    ]
    if (wineVersion.type === 'proton') {
      requiredPrefixFiles = [
        'pfx.lock',
        'tracked_files',
        'version',
        'config_info',
        ...requiredPrefixFiles.map((path) => join('pfx', path))
      ]
    }
    requiredPrefixFiles = requiredPrefixFiles.map((path) =>
      join(winePrefix, path)
    )
    requiredPrefixFiles.push(winePrefix)

    if (!requiredPrefixFiles.every((path) => existsSync(path))) {
      logWarning(
        'Required prefix files are missing, running `verifyWinePrefix` to create prefix',
        LogPrefix.Backend
      )
      mkdirSync(winePrefix, { recursive: true })
      await verifyWinePrefix(settings)
    }
  }

  if (!(await validWine(wineVersion))) {
    return { stdout: '', stderr: 'Invalid wine' }
  }

  const env_vars: Record<string, string> = {
    ...process.env,
    ...options?.env,
    ...setupEnvVars(settings, gameInstallPath),
    ...setupWineEnvVars(settings, installFolderName),
    PROTON_VERB: protonVerb
  }

  // UMU uses GAMEID to pick Proton fixes and store metadata. Sideloaded apps
  // (and installers) have no store-provided id, so allow overriding it.
  if (settings.umuGameId?.trim()) {
    env_vars.GAMEID = settings.umuGameId.trim()
  }

  if (ignoreLogging) {
    delete env_vars['PROTON_LOG']
  }

  const wineBin = wineVersion.bin.replaceAll("'", '')
  const umuSupported = await isUmuSupported(settings)
  const runnerBin = umuSupported ? await getUmuPath() : wineBin

  if (wineVersion.type === 'proton' && !umuSupported) {
    commandParts.unshift(protonVerb)
  }

  logDebug(['Running Wine command:', commandParts.join(' ')], LogPrefix.Backend)

  return new Promise<{ stderr: string; stdout: string }>((res) => {
    const wrappers = options?.wrappers || []
    let bin = runnerBin

    if (wrappers.length) {
      bin = wrappers.shift()!
      commandParts.unshift(...wrappers, runnerBin)
    }

    const child = spawn(bin, commandParts, {
      env: env_vars,
      cwd: startFolder
    })
    child.stdout.setEncoding('utf-8')
    child.stderr.setEncoding('utf-8')

    if (options?.logWriters) {
      options.logWriters.forEach((writer) =>
        writer.writeString(
          `Wine Command: ${bin} ${commandParts.join(' ')}\n\nGame Log:\n`
        )
      )
    }

    const stdout = memoryLog()
    const stderr = memoryLog()

    child.stdout.on('data', (data: string) => {
      options?.logWriters?.forEach((writer) => writer.writeString(data))

      if (options?.onOutput) {
        options.onOutput(data, child, 'stdout')
      }

      stdout.push(data)
    })

    child.stderr.on('data', (data: string) => {
      options?.logWriters?.forEach((writer) => writer.writeString(data))

      if (options?.onOutput) {
        options.onOutput(data, child, 'stderr')
      }

      stderr.push(data)
    })

    child.on('close', async (code) => {
      const response = {
        stderr: stderr.join(''),
        stdout: stdout.join(''),
        code
      }

      if (wait && wineVersion.wineserver) {
        await new Promise<void>((res_wait) => {
          const wait_child = spawn(wineVersion.wineserver!, ['--wait'], {
            env: env_vars,
            cwd: startFolder
          })

          wait_child.on('close', () => {
            res_wait()
          })
        })
      }

      res(response)
    })

    child.on('error', (error) => {
      console.log(error)
    })
  })
}

interface RunnerProps {
  name: Runner
  logPrefix: LogPrefix
  bin: string
  dir?: string
}

const commandsRunning: Record<string, Promise<ExecResult>> = {}

let shouldUsePowerShell: boolean | null = null

function appNameFromCommandParts(commandParts: string[], runner: Runner) {
  let appNameIndex = -1
  let idx = -1

  switch (runner) {
    case 'gog':
      idx = commandParts.findIndex((value) => value === 'launch')
      if (idx > -1) {
        // for GOGdl, between `launch` and the app name there's another element
        appNameIndex = idx + 2
      } else {
        // for the `download`, `repair` and `update` command it's right after
        idx = commandParts.findIndex((value) =>
          ['download', 'repair', 'update'].includes(value)
        )
        if (idx > -1) {
          appNameIndex = idx + 1
        }
      }
      break
    case 'legendary':
      // for legendary, the appName comes right after the commands
      idx = commandParts.findIndex((value) =>
        ['launch', 'install', 'repair', 'update'].includes(value)
      )
      if (idx > -1) {
        appNameIndex = idx + 1
      }
      break
    case 'nile':
      // for nile, we pass the appName as the last command part
      idx = commandParts.findIndex((value) =>
        ['launch', 'install', 'update', 'verify'].includes(value)
      )
      if (idx > -1) {
        appNameIndex = commandParts.length - 1
      }
      break
  }

  return appNameIndex > -1 ? commandParts[appNameIndex] : ''
}

function buildPowerShellCommand(
  commandParts: string[],
  fullRunnerPath: string
): string[] {
  if (fullRunnerPath.toLowerCase().endsWith('.lnk')) {
    const script =
      `$process = Start-Process cmd.exe -ArgumentList '/c ""${fullRunnerPath}""' ` +
      '-Wait -NoNewWindow -PassThru'
    return [
      '-NoProfile',
      '-Command',
      `${script}; if ($null -eq $process) { exit 1 }; exit $process.ExitCode`
    ]
  }

  const argsAsString = commandParts
    .map((part) => part.replaceAll('\\', '\\\\'))
    .map((part) => `"\`"${part}\`""`)
    .join(',')
  const startProcessParts = [
    'Start-Process',
    `"\`"${fullRunnerPath}\`""`,
    '-Wait',
    '-NoNewWindow',
    '-PassThru'
  ]
  let script = `$process = ${startProcessParts.join(' ')}`
  if (argsAsString) script += ` -ArgumentList ${argsAsString}`
  script += '; if ($null -eq $process) { exit 1 }; exit $process.ExitCode'
  return ['-NoProfile', '-Command', script]
}

async function callRunner(
  commandParts: string[],
  runner: RunnerProps,
  options: CallRunnerOptions
): Promise<ExecResult> {
  const appName = appNameFromCommandParts(commandParts, runner.name)

  // Automatically add the relevant LogWriter for the runner
  options.logWriters ??= []
  options.logWriters.push(getRunnerLogWriter(runner.name))

  // Necessary to get rid of possible undefined or null entries, else
  // TypeError is triggered
  commandParts = commandParts.filter(Boolean)

  let bin = runner.bin
  let fullRunnerPath = runner.dir ? join(runner.dir, bin) : bin

  // macOS/Linux: `spawn`ing an executable in the current working directory
  // requires a "./"
  if (!isWindows && !isAbsolute(bin) && runner.dir) bin = './' + bin

  // Build the redacted command before any PowerShell rewriting: the
  // sensitive flags are part of the original arguments, not the wrapper.
  const safeCommand = getRunnerCallWithoutCredentials(
    [...commandParts],
    options?.env,
    fullRunnerPath
  )

  // On Windows: Use PowerShell's `Start-Process` to wait for the process and
  // its children to exit, provided PowerShell is available
  if (shouldUsePowerShell === null)
    shouldUsePowerShell =
      isWindows && !!(await searchForExecutableOnPath('powershell'))

  if (shouldUsePowerShell && options?.waitForChildProcesses !== false) {
    commandParts = buildPowerShellCommand(commandParts, fullRunnerPath)
    bin = fullRunnerPath = 'powershell'
  }

  const prefix = `${options.logMessagePrefix ?? 'Running command'}:`
  logInfo([prefix, safeCommand], runner.logPrefix)

  if (options?.logWriters) {
    for (const writer of options.logWriters) {
      await writer.logInfo(
        [prefix, safeCommand, '\n\n'].filter(Boolean).join(' ')
      )
      if (appName) await writer.logInfo('Game Output:')
    }
  }

  // check if the same command is currently running
  // if so, return the same promise instead of running it again
  const key = [runner.name, commandParts].join(' ')
  const currentPromise = commandsRunning[key]

  if (key in commandsRunning) {
    return currentPromise
  }

  const abortId = options?.abortId || appName || Math.random().toString()
  const abortController = createAbortController(abortId)

  let promise = new Promise<ExecResult>((res, rej) => {
    const child = spawn(bin, commandParts, {
      cwd: options?.cwd || runner.dir,
      env: { ...process.env, ...options?.env },
      signal: abortController.signal
    })

    // JSON results must stay complete
    const stdout = memoryLog(options?.fullOutput ? Infinity : undefined)
    const stderr = memoryLog()

    child.stdout.setEncoding('utf-8')
    child.stdout.on('data', (data: string) => {
      const stringToLog = options?.logSanitizer
        ? options.logSanitizer(data)
        : data

      options?.logWriters?.forEach((writer) => writer.writeString(stringToLog))

      if (options?.onOutput) {
        options.onOutput(data, child, 'stdout')
      }

      stdout.push(options?.fullOutput ? data : data.trim())
    })

    child.stderr.setEncoding('utf-8')
    child.stderr.on('data', (data: string) => {
      const stringToLog = options?.logSanitizer
        ? options.logSanitizer(data)
        : data

      options?.logWriters?.forEach((writer) => writer.writeString(stringToLog))

      if (options?.onOutput) {
        options.onOutput(data, child, 'stderr')
      }

      stderr.push(data.trim())
    })

    child.on('close', (code, signal) => {
      errorHandler(
        // Full stdout is data only
        options?.fullOutput
          ? stderr.join()
          : `${stdout.join().concat(stderr.join())}`,
        appName,
        runner.name
      )

      if (signal && !child.killed) {
        rej(new Error(`Process terminated with signal ${signal}`))
      }

      res({
        stdout: stdout.join(),
        stderr: stderr.join('\n'),
        exitCode: code ?? undefined
      })
    })

    child.on('error', (error) => {
      rej(error)
    })
  })

  promise = promise
    .then(({ stdout, stderr, exitCode }) => {
      return { stdout, stderr, fullCommand: safeCommand, exitCode }
    })
    .catch((error) => {
      if (abortController.signal.aborted) {
        logInfo(['Abort command', `"${safeCommand}"`], runner.logPrefix)

        return {
          stdout: '',
          stderr: '',
          fullCommand: safeCommand,
          abort: true
        }
      }

      errorHandler(error, appName, runner.name)

      logError(
        ['Error running', 'command', `"${safeCommand}":`, error],
        runner.logPrefix
      )

      return { stdout: '', stderr: `${error}`, fullCommand: safeCommand, error }
    })
    .finally(() => {
      // remove from list when done
      delete commandsRunning[key]
      deleteAbortController(abortId)
    })

  // keep track of which commands are running
  commandsRunning[key] = promise

  return promise
}

/**
 * Generates a formatted, safe command that can be logged
 * @param command The runner command that's executed, e.g. install, list, etc.
 * Note that this will be modified, so pass a copy of your actual command parts
 * @param env Enviroment variables to use
 * @param wrappers Wrappers to use (gamemode, steam runtime, etc.)
 * @param runnerPath The full path to the runner executable
 * @returns
 */
function getRunnerCallWithoutCredentials(
  command: string[] | LegendaryCommand,
  env: Record<string, string> | NodeJS.ProcessEnv = {},
  runnerPath: string
): string {
  if (!Array.isArray(command))
    command = libraryManagerMap['legendary'].commandToArgsArray(command)

  const modifiedCommand = [...command]
  // Redact sensitive arguments (Authorization Code for Legendary, token for
  // GOGDL, password (`-p`)/Steam Guard code for Aurelia)
  for (const sensitiveArg of [
    '--code',
    '--token',
    '--password',
    '-p',
    '--guard'
  ]) {
    // PowerShell's argument formatting is quite different, instead of having
    // arguments as members of `command`, they're all in one specific member
    // (the one after "-ArgumentList")
    if (runnerPath === 'powershell') {
      const argumentListIndex = modifiedCommand.indexOf('-ArgumentList') + 1
      if (!argumentListIndex) continue
      modifiedCommand[argumentListIndex] = modifiedCommand[
        argumentListIndex
      ].replace(
        new RegExp(`"${sensitiveArg}","(.*?)"`),
        `"${sensitiveArg}","<redacted>"`
      )
    } else {
      const sensitiveArgIndex = modifiedCommand.indexOf(sensitiveArg)
      if (sensitiveArgIndex === -1) {
        continue
      }
      modifiedCommand[sensitiveArgIndex + 1] = '<redacted>'
    }
  }

  const formattedEnvVars: string[] = []
  for (const [key, value] of Object.entries(env)) {
    // Only add variables if they aren't already defined in our own env
    if (key in process.env) {
      if (value === process.env[key]) {
        continue
      }
    }
    formattedEnvVars.push(`${key}=${quoteIfNecessary(value ?? '')}`)
  }

  return [
    ...formattedEnvVars,
    quoteIfNecessary(runnerPath),
    ...modifiedCommand.map(quoteIfNecessary)
  ].join(' ')
}

/**
 * Converts Unix paths to Windows ones or vice versa
 * @param path The Windows/Unix path you have
 * @param game Required for runWineCommand
 * @param variant The path variant (Windows/Unix) that you'd like to get (passed to `winepath` as -u/-w)
 * @returns The path returned by `winepath`
 */
async function getWinePath({
  path,
  gameSettings,
  variant = 'unix'
}: {
  path: string
  gameSettings: GameSettings
  variant?: 'win' | 'unix'
}): Promise<string> {
  const [result] = await getWinePaths({ paths: [path], gameSettings, variant })
  return result
}

/**
 * Like getWinePath, but converts all paths in a single Wine boot
 * @returns One result per path, in the same order (empty strings on failure)
 */
async function getWinePaths({
  paths,
  gameSettings,
  variant = 'unix'
}: {
  paths: string[]
  gameSettings: GameSettings
  variant?: 'win' | 'unix'
}): Promise<string[]> {
  logDebug(`Getting wine path for ${paths.join(', ')}.`, LogPrefix.Backend)
  // TODO: Proton has a special verb for getting Unix paths, and another one for Windows ones. Use those instead
  //       Note that this would involve running `proton runinprefix cmd /c echo path` first to expand env vars
  //       https://github.com/ValveSoftware/Proton/blob/4221d9ef07cc38209ff93dbbbca9473581a38255/proton#L1526-L1533
  const { stdout, stderr } = await runWineCommand({
    gameSettings,
    commandParts: [
      'cmd',
      '/c',
      'winepath',
      variant === 'unix' ? '-u' : '-w',
      ...paths
    ],
    wait: false,
    protonVerb: 'runinprefix',
    ignoreLogging: true
  })

  const results =
    paths.length === 1
      ? [extractWinePath(stdout, variant)].filter(Boolean)
      : extractWinePaths(stdout, variant, paths.length)
  if (!results?.length) {
    logError(
      `Couldn't get wine path for ${paths.join(', ')}.\n${stderr}`,
      LogPrefix.Backend
    )
    return paths.map(() => '')
  }

  return results
}

async function runBeforeLaunchScript(
  gameInfo: GameInfo,
  gameSettings: GameSettings,
  logWriter: LogWriter
) {
  if (!gameSettings.beforeLaunchScriptPath) {
    return true
  }

  await logWriter.writeString(
    `Running script before ${gameInfo.title} (${gameSettings.beforeLaunchScriptPath})\n`
  )

  return runScriptForGame(gameInfo, gameSettings, 'before', logWriter)
}

async function runAfterLaunchScript(
  gameInfo: GameInfo,
  gameSettings: GameSettings,
  logWriter: LogWriter
) {
  if (!gameSettings.afterLaunchScriptPath) {
    return true
  }

  await logWriter.writeString(
    `Running script after ${gameInfo.title} (${gameSettings.afterLaunchScriptPath})\n`
  )
  return runScriptForGame(gameInfo, gameSettings, 'after', logWriter)
}

/* Execute script before launch/after exit, wait until the script
 * exits to continue
 *
 * The script can start sub-processes with `bash another-command &`
 * if `another-command` should run asynchronously
 *
 * For example:
 *
 * ```
 * #!/bin/bash
 *
 * echo "this runs before/after the game"
 * bash ./another.bash & # this is launched before/after the game but is not waited
 * echo "this also runs before/after the game too" > someoutput.txt
 * ```
 *
 * Notes:
 * - Output and logs are printed in the game's log
 * - Make sure the script is executable
 * - Make sure any async process is not stuck running in the background forever,
 *   use the after script to kill any running process if that's the case
 */
async function runScriptForGame(
  gameInfo: GameInfo,
  gameSettings: GameSettings,
  scriptStage: 'before' | 'after',
  logWriter: LogWriter
): Promise<boolean | string> {
  return new Promise((resolve, reject) => {
    const scriptPath = gameSettings[`${scriptStage}LaunchScriptPath`]
    const scriptEnv = {
      HEROIC_GAME_APP_NAME: gameInfo.app_name,
      HEROIC_GAME_EXEC: gameInfo.install.executable,
      HEROIC_GAME_PREFIX: gameSettings.winePrefix,
      HEROIC_GAME_RUNNER: gameInfo.runner,
      HEROIC_GAME_SCRIPT_STAGE: scriptStage,
      HEROIC_GAME_TITLE: gameInfo.title,
      HEROIC_GAME_SETTINGS: JSON.stringify(gameSettings),
      HEROIC_GAME_INFO: JSON.stringify(gameInfo),
      ...process.env
    }
    const child = spawn(scriptPath, {
      cwd: gameInfo.install.install_path,
      env: scriptEnv
    })
    child.stdout.setEncoding('utf-8')
    child.stderr.setEncoding('utf-8')

    if (gameSettings.verboseLogs) {
      child.stdout.on('data', (data: string) => {
        logWriter.writeString(data)
      })

      child.stderr.on('data', (data: string) => {
        logWriter.writeString(data)
      })
    }

    child.on('error', (err) => {
      if (gameSettings.verboseLogs) {
        logWriter.logError(err)
      }
      reject(err)
    })

    child.on('exit', () => {
      resolve(true)
    })
  })
}

export {
  prepareLaunch,
  launchCleanup,
  prepareWineLaunch,
  setupEnvVars,
  setupWrapperEnvVars,
  setupWineEnvVars,
  setupProtonSettingsEnvVars,
  setupWrappers,
  runWineCommand,
  callRunner,
  buildPowerShellCommand,
  getRunnerCallWithoutCredentials,
  getWinePath,
  getWinePaths,
  launchEventCallback,
  getKnownFixesEnvVariables
}
