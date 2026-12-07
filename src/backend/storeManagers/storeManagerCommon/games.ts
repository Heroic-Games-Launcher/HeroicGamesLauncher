import { GameSettings, WineCommandArgs } from 'common/types'
import {
  getSideloadPreset,
  getSideloadPresetLaunchArgs,
  getSideloadPresetLaunchEnv
} from 'common/sideload_presets'
import { GameConfig } from '../../game_config'
import { logInfo, LogPrefix, logWarning } from 'backend/logger'
import { basename, dirname } from 'path'
import { constants as FS_CONSTANTS } from 'graceful-fs'
import i18next from 'i18next'
import {
  callRunner,
  getKnownFixesEnvVariables,
  launchCleanup,
  prepareLaunch,
  prepareWineLaunch,
  runWineCommand,
  setupEnvVars,
  setupWrapperEnvVars,
  setupWrappers
} from '../../launcher'
import { access, chmod } from 'fs/promises'
import shlex from 'shlex'
import { showDialogBoxModalAuto } from '../../dialog/dialog'
import {
  createAbortController,
  deleteAbortController
} from '../../utils/aborthandler/aborthandler'
import { BrowserWindow, dialog, Menu, shell } from 'electron'
import { sendGameStatusUpdate, spawnAsync } from 'backend/utils'
import { isLinux, isMac, isWindows } from 'backend/constants/environment'
import { windowIcon } from 'backend/constants/paths'

import type LogWriter from 'backend/logger/log_writer'
import { Game } from '../../../common/types/game_manager'

export async function getAppSettings(appName: string): Promise<GameSettings> {
  return (
    GameConfig.get(appName).config ||
    (await GameConfig.get(appName).getSettings())
  )
}

type BrowserGameOptions = {
  browserUrl: string
  abortId: string
  customUserAgent?: string
  launchFullScreen?: boolean
}

const openNewBrowserGameWindow = async ({
  browserUrl,
  abortId,
  customUserAgent,
  launchFullScreen
}: BrowserGameOptions): Promise<boolean> => {
  const hostname = new URL(browserUrl).hostname

  return new Promise((res) => {
    const browserGame = new BrowserWindow({
      icon: windowIcon,
      fullscreen: launchFullScreen ?? false,
      autoHideMenuBar: true,
      webPreferences: {
        partition: `persist:${hostname}`,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false
      }
    })

    // Remote web apps should never be able to open arbitrary native windows or
    // request sensitive permissions. Login popups are kept inside Electron so
    // that the session (and therefore the login) is shared with the app.
    browserGame.webContents.setWindowOpenHandler(({ url }) => {
      if (!/^https?:\/\//i.test(url)) {
        return { action: 'deny' }
      }
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          webPreferences: {
            partition: `persist:${hostname}`,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
          }
        }
      }
    })

    const allowedPermissions = new Set([
      'fullscreen',
      'pointerLock',
      'clipboard-sanitized-write'
    ])
    browserGame.webContents.session.setPermissionRequestHandler(
      (_contents, permission, callback) => {
        callback(allowedPermissions.has(permission))
      }
    )
    browserGame.webContents.session.setPermissionCheckHandler(
      (_contents, permission) => allowedPermissions.has(permission)
    )

    browserGame.setMenu(
      Menu.buildFromTemplate([
        { role: 'close' },
        { role: 'reload' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' }
      ])
    )

    const defaultUserAgent =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36'
    browserGame.webContents.userAgent = customUserAgent ?? defaultUserAgent

    browserGame.menuBarVisible = false
    browserGame.loadURL(browserUrl)
    browserGame.on('ready-to-show', () => browserGame.show())

    const abortController = createAbortController(abortId)

    abortController.signal.addEventListener('abort', () => {
      browserGame.close()
    })

    browserGame.webContents.on('will-prevent-unload', (event) => {
      const choice = dialog.showMessageBoxSync(browserGame, {
        type: 'question',
        buttons: ['Yes', 'No'],
        title: i18next.t(
          'box.warning.sideload.confirmExit.title',
          'Are you sure you want to quit?'
        ),
        message: i18next.t(
          'box.warning.sideload.confirmExit.message',
          'Any unsaved progress might be lost'
        ),
        defaultId: 0,
        cancelId: 1
      })
      const leave = choice === 0
      if (leave) {
        event.preventDefault()
      }
    })

    browserGame.on('closed', () => {
      deleteAbortController(abortId)
      res(true)
    })
  })
}

/*
 * Automatially executes command properly according to operating system
 *  on Windows pre-appends powershell command to spawn UAC prompt
 */
export async function runSetupCommand(wineArgs: WineCommandArgs) {
  if (isWindows) {
    // Run shell
    const [exe, ...args] = wineArgs.commandParts
    return spawnAsync(
      'powershell',
      [
        '-NoProfile',
        'Start-Process',
        '-FilePath',
        exe,
        '-Verb',
        'RunAs',
        '-Wait',
        '-ArgumentList',
        // TODO: Verify how Powershell will handle those
        args
          .map((argument) => {
            if (argument.includes(' ')) {
              // Add super quotes:tm:
              argument = '`"' + argument + '`"'
            }
            // Add normal quotes
            argument = '"' + argument + '"'
            return argument
          })
          .join(',')
      ],
      { cwd: wineArgs.startFolder }
    )
  } else {
    return runWineCommand(wineArgs)
  }
}

export async function launchGame(
  game: Game,
  logWriter: LogWriter,
  args: string[] = []
): Promise<boolean> {
  const gameInfo = game.getGameInfo()
  const appName = gameInfo.app_name
  const runner = gameInfo.runner

  let {
    install: { executable }
  } = gameInfo

  const { browserUrl, customUserAgent, launchFullScreen, launchUrl } = gameInfo

  const gameSettingsOverrides = await GameConfig.get(appName).getSettings()
  if (
    gameSettingsOverrides.targetExe !== undefined &&
    gameSettingsOverrides.targetExe !== ''
  ) {
    executable = gameSettingsOverrides.targetExe
  }

  if (browserUrl) {
    sendGameStatusUpdate({
      appName,
      runner: gameInfo.runner,
      status: 'playing'
    })

    try {
      return await openNewBrowserGameWindow({
        browserUrl,
        abortId: appName,
        customUserAgent,
        launchFullScreen
      })
    } finally {
      sendGameStatusUpdate({
        appName,
        runner: gameInfo.runner,
        status: 'done'
      })
    }
  }

  // Scanned store games can be launched through the store client via its URL
  // protocol, but an executable (including one chosen while editing the game)
  // takes precedence so edits are respected.
  if (launchUrl && !executable) {
    logInfo(
      `launching ${appName} through protocol: ${launchUrl}`,
      LogPrefix.Backend
    )
    if (isWindows) {
      await shell.openExternal(launchUrl)
      return true
    }

    const gameSettings = await getAppSettings(appName)
    await runWineCommand({
      gameSettings,
      commandParts: ['start', launchUrl],
      wait: false,
      protonVerb: 'run'
    })
    return true
  }

  const preset =
    runner === 'sideload' && gameInfo.presetId
      ? getSideloadPreset(gameInfo.presetId)
      : undefined
  const presetLaunchArgs = preset
    ? getSideloadPresetLaunchArgs(preset, process.platform)
    : []
  const presetLaunchEnv = preset ? getSideloadPresetLaunchEnv(preset) : {}

  const gameSettings = await getAppSettings(appName)
  const { launcherArgs } = gameSettings
  const extraArgs = [
    ...shlex.split(launcherArgs ?? ''),
    ...presetLaunchArgs,
    ...args
  ]
  const extraArgsJoined = extraArgs.join(' ')

  if (executable) {
    const isNative = game.isNative()
    const {
      success: launchPrepSuccess,
      failureReason: launchPrepFailReason,
      rpcClient,
      mangoHudCommand,
      gameScopeCommand,
      gameModeBin,
      steamRuntime
    } = await prepareLaunch(gameSettings, logWriter, gameInfo, isNative)

    if (!isNative) {
      await prepareWineLaunch(game, logWriter)
    }

    const wrappers = setupWrappers(
      gameSettings,
      mangoHudCommand,
      gameModeBin,
      gameScopeCommand,
      // `steamRuntime` is the path to umu if the Steam runtime option is
      // enabled. If we are running a game with Wine, we end up calling
      // `runWineCommand` below. That function automatically adds an umu wrapper
      // for us. If we thus add umu here again, we'd end up running umu inside
      // umu, which won't go well. So, only add the wrapper here if we're
      // running a native game
      isNative && steamRuntime?.length ? [...steamRuntime] : undefined
    )

    const env = {
      ...setupWrapperEnvVars({ appName, appRunner: runner }),
      ...setupEnvVars(gameSettings, gameInfo.install.install_path),
      ...getKnownFixesEnvVariables(appName, runner)
    }

    if (!launchPrepSuccess) {
      logWriter.logError(['Launch aborted:', launchPrepFailReason])
      launchCleanup()
      showDialogBoxModalAuto({
        title: i18next.t('box.error.launchAborted', 'Launch aborted'),
        message: launchPrepFailReason!,
        type: 'ERROR'
      })
      return false
    }

    sendGameStatusUpdate({
      appName,
      runner: gameInfo.runner,
      status: 'playing'
    })

    // Native
    if (isNative) {
      logInfo(
        `launching native sideloaded game: ${executable} ${extraArgsJoined}`,
        LogPrefix.Backend
      )

      try {
        await access(executable, FS_CONSTANTS.X_OK)
      } catch {
        logWarning(
          'File not executable, changing permissions temporarily',
          LogPrefix.Backend
        )
        // On Mac, it gives an error when changing the permissions of the file inside the app bundle. But we need it for other executables like scripts.
        if (isLinux || (isMac && !executable.endsWith('.app'))) {
          await chmod(executable, 0o775)
        }
      }

      if (wrappers.length > 0) {
        extraArgs.unshift(...wrappers, executable)
        executable = extraArgs.shift()!
      }

      await callRunner(
        extraArgs,
        {
          name: runner,
          logPrefix: LogPrefix.Backend,
          bin: basename(executable),
          dir: dirname(executable)
        },
        {
          env,
          wrappers,
          logWriters: [logWriter],
          logMessagePrefix: LogPrefix.Backend
        }
      )

      launchCleanup(rpcClient)
      return true
    }

    logInfo(
      `launching non-native sideloaded: ${executable} ${extraArgsJoined}`,
      LogPrefix.Backend
    )

    await runWineCommand({
      commandParts: [executable, ...extraArgs],
      gameSettings,
      wait: true,
      protonVerb: 'waitforexitandrun',
      startFolder: dirname(executable),
      options: {
        wrappers,
        logWriters: [logWriter],
        env: { ...env, ...presetLaunchEnv },
        logMessagePrefix: LogPrefix.Backend
      }
    })

    launchCleanup(rpcClient)

    return true
  }
  return false
}
