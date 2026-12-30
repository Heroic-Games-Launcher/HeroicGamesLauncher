import { GameConfig } from '../../game_config'
import {
  errorHandler,
  getFileSize,
  spawnAsync,
  sendGameStatusUpdate,
  sendProgressUpdate,
  shutdownWine,
  moveOnUnix,
  moveOnWindows
} from '../../utils'
import { join, relative, dirname, basename, isAbsolute } from 'node:path'
import * as fs from 'fs'
import axios, { AxiosProgressEvent } from 'axios'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import {
  ExtraInfo,
  GameInfo,
  GameSettings,
  ExecResult,
  InstallArgs,
  InstalledInfo,
  LaunchOption,
  InstallProgress,
  CloudSyncResult
} from 'common/types'
import { existsSync, rmSync } from 'graceful-fs'
import { installedGamesStore, libraryStore } from './electronStores'
import {
  logError,
  logInfo,
  LogPrefix,
  logWarning,
  createGameLogWriter,
  logDebug
} from 'backend/logger'
import {
  prepareLaunch,
  launchCleanup,
  setupEnvVars,
  setupWrapperEnvVars,
  setupWrappers,
  callRunner,
  getKnownFixesEnvVariables,
  prepareWineLaunch,
  runWineCommand
} from '../../launcher'
import {
  addShortcuts as addShortcutsUtil,
  removeShortcuts as removeShortcutsUtil
} from '../../shortcuts/shortcuts/shortcuts'
import { removeNonSteamGame } from '../../shortcuts/nonesteamgame/nonesteamgame'
import shlex from 'shlex'
import { ZoomInstallPlatform } from 'common/types/zoom'
import { steamRuntimeForWrappers } from './launch'
import {
  linuxInstallerPath,
  resolveCaseInsensitivePath,
  findBatchLauncher,
  parseBatchLauncher
} from './install'
import { applyLinuxGameFiles } from './linuxInstall'
import { missingInstallersError } from './errors'
import { resolveZoomInstallSelection } from './selection'
import { ZoomFileGroups, zoomFilesBytes } from 'common/zoomFiles'
import {
  stoppedGameStatus,
  stopNeedsWineShutdown,
  stopNativeGame
} from './stop'
import { t } from 'i18next'
import { showDialogBoxModalAuto } from '../../dialog/dialog'
import { sendFrontendMessage } from '../../ipc'
import { Game } from 'common/types/game_manager'
import { isLinux, isMac, isWindows } from 'backend/constants/environment'
import { libraryManagerMap } from '..'
import { isUmuSupported } from 'backend/utils/compatibility_layers'
import { getUmuId } from 'backend/wiki_game_info/umu/utils'
import { getZoomScreenshots } from './screenshots'

import type LogWriter from 'backend/logger/log_writer'
import { rm, writeFile } from 'node:fs/promises'

export default class ZoomGame implements Game {
  private readonly id: string

  constructor(id: string) {
    this.id = id
  }

  private async findDosboxExecutable(dir: string): Promise<string | undefined> {
    let list: fs.Dirent[]
    try {
      list = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch (error) {
      logError(
        `Error reading directory ${dir} for dosbox.exe: ${error}`,
        LogPrefix.Zoom
      )
      return undefined // Cannot read dir, so stop here for this branch
    }

    for (const file of list) {
      const fullPath = join(dir, file.name)
      if (file.isDirectory()) {
        const result = await this.findDosboxExecutable(fullPath)
        if (result) {
          return result
        }
      } else if (file.name.toLowerCase() === 'dosbox.exe') {
        return fullPath
      }
    }

    return undefined
  }

  private async findConfFiles(dir: string): Promise<string[]> {
    let confFiles: string[] = []
    try {
      const list = await fs.promises.readdir(dir, { withFileTypes: true })
      for (const file of list) {
        const fullPath = join(dir, file.name)
        if (file.isDirectory()) {
          confFiles = confFiles.concat(await this.findConfFiles(fullPath))
        } else if (file.name.toLowerCase().endsWith('.conf')) {
          confFiles.push(fullPath)
        }
      }
    } catch (error) {
      logError(`Error finding .conf files in ${dir}: ${error}`, LogPrefix.Zoom)
    }
    return confFiles
  }

  async getExtraInfo(): Promise<ExtraInfo> {
    // Zoom.py doesn't have direct equivalents for reqs, changelog, etc.
    // This part would need to be implemented if the Zoom API provides such data.
    const gameInfo = this.getGameInfo()
    const title = gameInfo.title
    const screenshots = await getZoomScreenshots(this.id, title)
    const libraryExtra = gameInfo.extra
    const extra: ExtraInfo = {
      about: libraryExtra?.about ?? { description: '', shortDescription: '' },
      reqs: libraryExtra?.reqs ?? [],
      releaseDate: undefined,
      storeUrl: undefined,
      changelog: undefined,
      genres: libraryExtra?.genres,
      screenshots
    }
    return extra
  }

  getGameInfo(): GameInfo {
    const info = libraryManagerMap['zoom'].getGameInfo(this.id)
    if (!info) {
      logError(
        [
          'Could not get game info for',
          `${this.id},`,
          'returning empty object. Something is probably gonna go wrong soon'
        ],
        LogPrefix.Zoom
      )
      return {
        app_name: '',
        runner: 'zoom',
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

  async importGame(): Promise<ExecResult> {
    // The original zoom.py doesn't have an explicit "import" function for installed games.
    // It relies on scanning the library. This function might need to be adapted
    // if Zoom has a way to import already installed games.
    logWarning(
      `Import game not fully implemented for Zoom: ${this.id}`,
      LogPrefix.Zoom
    )
    return { stdout: '', stderr: 'Import not fully implemented' }
  }

  private defaultTmpProgress = () => ({
    bytes: undefined,
    eta: '',
    percent: undefined,
    diskSpeed: undefined,
    downSpeed: undefined
  })
  private tmpProgress: InstallProgress | undefined

  onInstallOrUpdateOutput(
    action: 'installing' | 'updating',
    data: string,
    total: number
  ) {
    if (data.length === 0) return

    if (!this.tmpProgress) {
      this.tmpProgress = this.defaultTmpProgress()
    }
    // This part needs to be adapted to parse output from the actual installer.
    // For now, it's a placeholder.
    logDebug(
      `Installer output for ${this.id}: ${data}% (total: ${getFileSize(total)})`,
      LogPrefix.Zoom
    )

    this.tmpProgress.percent = parseInt(data)
    if (this.tmpProgress.percent > 100) {
      this.tmpProgress.percent = 100
    }
    this.tmpProgress.bytes = undefined
    this.tmpProgress.eta = 'N/A'
    this.tmpProgress.downSpeed = 0
    this.tmpProgress.diskSpeed = 0

    sendProgressUpdate({
      appName: this.id,
      runner: 'zoom',
      status: action,
      progress: this.tmpProgress
    })
  }

  async install({
    path,
    platformToInstall,
    installLanguage,
    zoomFileIds
  }: InstallArgs): Promise<{
    status: 'done' | 'error' | 'abort'
    error?: string
  }> {
    logInfo(
      `Installing ${this.id} to ${path} for platform ${platformToInstall}`,
      LogPrefix.Zoom
    )
    logInfo(`Installation path: ${path}`, LogPrefix.Zoom)

    const gameInfo = this.getGameInfo()
    if (!gameInfo || !gameInfo.folder_name) {
      logError(`Game info not found for ${this.id}`, LogPrefix.Zoom)
      return { status: 'error', error: 'Game info not found' }
    }

    const installPlatform =
      platformToInstall.toLowerCase() as ZoomInstallPlatform
    let finalInstallPlatform = installPlatform

    let files: ZoomFileGroups
    try {
      files = await libraryManagerMap['zoom'].getFiles(this.id, installPlatform)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      logError([`File lookup failed for ${this.id}:`, message], LogPrefix.Zoom)
      return { status: 'error', error: message }
    }

    if (!files.game.length && !files.extras.length) {
      const error = missingInstallersError(installPlatform)
      logError(`${error} (${this.id})`, LogPrefix.Zoom)
      return { status: 'error', error }
    }

    const selectionResult = resolveZoomInstallSelection(
      files,
      zoomFileIds,
      t(
        'zoom.collections.selectOne',
        'Select at least one game file to continue.'
      )
    )
    if ('error' in selectionResult) {
      logError(`${selectionResult.error} (${this.id})`, LogPrefix.Zoom)
      return { status: 'error', error: selectionResult.error }
    }

    const { selection, ids: selectedFileIds } = selectionResult
    const selectedFiles = [...selection.game, ...selection.extras]

    const installPath = join(path, gameInfo.folder_name)
    const downloadRoot = join(path, '.zoom-download')
    const infFilePath = join(downloadRoot, 'zoom_installer.inf')

    let totalSize = zoomFilesBytes(selectedFiles)
    let downloaded = 0

    for (const file of selectedFiles) {
      const downloadPath = join(downloadRoot, file.filename)
      let fileDownloaded = 0

      // Create game directory
      fs.mkdirSync(downloadRoot, { recursive: true })

      // Download the file
      logInfo(`Downloading ${file.name} to ${downloadPath}`, LogPrefix.Zoom)

      if (!existsSync(downloadPath)) {
        try {
          const url =
            file.url ||
            (await libraryManagerMap['zoom'].getDownloadUrl(file.id))
          const response = await axios.get(url, {
            responseType: 'stream',
            onDownloadProgress: (progressEvent: AxiosProgressEvent) => {
              let percent: undefined | number
              if (progressEvent.bytes) {
                fileDownloaded = fileDownloaded + progressEvent.bytes
                percent = totalSize
                  ? Math.round(
                      ((downloaded + fileDownloaded) * 100) / totalSize
                    )
                  : 0
              }

              this.onInstallOrUpdateOutput(
                'installing',
                `${percent}`,
                totalSize
              )
            }
          })

          // Download beside the target and rename only when complete, so a
          // dropped connection cannot leave a truncated file that the next
          // attempt would trust as already downloaded.
          const partialPath = `${downloadPath}.partial`
          await pipeline(response.data, createWriteStream(partialPath))
          await fs.promises.rename(partialPath, downloadPath)
          logInfo(`Downloaded ${file.name} to ${downloadPath}`, LogPrefix.Zoom)

          downloaded = downloaded + file.total_size
        } catch (error) {
          await fs.promises
            .rm(`${downloadPath}.partial`, { force: true })
            .catch(() => {
              // The original failure is the one worth reporting.
            })

          if (selection.extras.some((extra) => extra.id === file.id)) {
            logWarning(
              [`Failed to download extra ${file.name}:`, error],
              LogPrefix.Zoom
            )
            totalSize -= file.total_size
            continue
          }

          logError(['Failed to download file:', error], LogPrefix.Zoom)
          return {
            status: 'error',
            error: `Failed to download ${file.name}: ${error}`
          }
        }
      } else {
        downloaded = downloaded + file.total_size
        logDebug(`File already exists ${downloadPath}, skipping`)
      }
    }

    // Execute the selected game files in the order the API lists them
    let installResult: ExecResult = { stdout: '', stderr: '' }
    let confFilesBefore: string[] = []
    let executable: string = ''

    if (installPlatform === 'linux') {
      fs.mkdirSync(installPath, { recursive: true })
      const linuxResult = await applyLinuxGameFiles(
        selection.game,
        installPath,
        async (file) => {
          const downloadPath = linuxInstallerPath(downloadRoot, file.filename)

          if (downloadPath.endsWith('.tar.xz')) {
            logInfo(`Extracting ${downloadPath}...`, LogPrefix.Zoom)
            return spawnAsync('tar', ['-xf', downloadPath, '-C', installPath])
          }

          await fs.promises.chmod(downloadPath, '755')
          return spawnAsync(downloadPath, [], { cwd: installPath })
        },
        (message) => logInfo(message, LogPrefix.Zoom)
      )

      if (linuxResult.error) {
        return {
          status: 'error',
          error: `Installer execution failed: ${linuxResult.error}`
        }
      }

      executable = linuxResult.executable ?? ''
      if (!executable) {
        const error =
          'Could not find start.sh after installing the selected files'
        logError(error, LogPrefix.Zoom)
        return { status: 'error', error }
      }

      installResult = { stdout: '', stderr: '' }
    } else {
      // windows

      const gameSettings = await this.getSettings()
      await writeFile(
        infFilePath,
        `[Setup]\nLang=english\nDisableWelcomePage=yes\nDisableDirPage=yes\nDisableProgramGroupPage=yes\nDisableReadyPage=yes\n`,
        { encoding: 'utf8' }
      )

      if (fs.existsSync(installPath)) {
        confFilesBefore = await this.findConfFiles(installPath)
      } else {
        fs.mkdirSync(installPath, { recursive: true })
      }

      for (const file of selection.game) {
        if (!file.filename.endsWith('.exe')) {
          continue
        }

        const installerPath = join(downloadRoot, file.filename)
        logInfo(`Executing installer: ${installerPath}`, LogPrefix.Zoom)

        installResult = await runWineCommand({
          commandParts: [
            installerPath,
            '/NORESTART',
            '/NOICONS',
            '/SP-',
            `/DIR=Z:${installPath.replaceAll('/', '\\')}`,
            `/LOADINF=Z:${infFilePath.replaceAll('/', '\\')}`,
            '/LOG=C:\\zoom_installer.log'
          ],
          gameSettings,
          gameInstallPath: path,
          wait: true,
          options: {
            logMessagePrefix: `Installing ${this.id}`,
            logWriters: [await createGameLogWriter(this.id, 'zoom', 'install')],
            abortId: this.id
          }
        })

        if (installResult.error) {
          break
        }
      }
    }

    if (installResult.error) {
      logError(
        ['Installer execution failed:', installResult.error],
        LogPrefix.Zoom
      )
      return {
        status: 'error',
        error: `Installer execution failed: ${installResult.error}`
      }
    }

    // After successful installation, we need to determine the actual executable path
    let isDosbox = false
    let dosboxConf: string[] | undefined
    let finalExecutable = ''

    if (installPlatform === 'windows') {
      logInfo(`Searching for executable in ${installPath}`, LogPrefix.Zoom)

      const confFilesAfter = await this.findConfFiles(installPath)
      const newConfFiles = confFilesAfter.filter(
        (f) => !confFilesBefore.includes(f)
      )

      if (newConfFiles.length > 0) {
        dosboxConf = newConfFiles
        const gameDirectory = dirname(newConfFiles[0])
        const dosboxExePath = await this.findDosboxExecutable(gameDirectory)
        if (dosboxExePath) {
          isDosbox = true
          if (isWindows) {
            finalExecutable = relative(installPath, dosboxExePath)
          } else {
            finalExecutable = 'dosbox'
            finalInstallPlatform = 'linux'
            const sourceDir = gameDirectory
            const destDir = join(path, gameInfo.folder_name)
            logInfo(
              `Copying DOSBox game files from ${sourceDir} to ${destDir}`,
              LogPrefix.Zoom
            )
            const items = await fs.promises.readdir(sourceDir)
            for (const item of items) {
              await fs.promises.cp(join(sourceDir, item), join(destDir, item), {
                recursive: true
              })
            }
            dosboxConf = newConfFiles.map((file) =>
              join(destDir, basename(file))
            )
          }
        }
      }

      if (!isDosbox) {
        // DOS/ScummVM packages ship .bat launchers (often with the game id as
        // an argument). Running the raw scummvm.exe opens the launcher instead
        // of the game, so prefer a top-level batch launcher when present.
        // Native Windows spawns the stored executable directly, so a .bat
        // there would only break the launch. The launcher preference is for
        // games running through Wine.
        let launcher: string | undefined
        if (!this.isNative()) {
          try {
            launcher = findBatchLauncher(installPath)
          } catch (error) {
            logError(`Error reading install dir: ${error}`, LogPrefix.Zoom)
          }
        }

        if (launcher) {
          finalExecutable = launcher
          logInfo(`Using launcher: ${launcher}`, LogPrefix.Zoom)
        } else {
          const findExes = async (dir: string): Promise<string[]> => {
            let exes: string[] = []
            try {
              const list = await fs.promises.readdir(dir, {
                withFileTypes: true
              })
              for (const file of list) {
                const fullPath = join(dir, file.name)
                if (file.isDirectory()) {
                  exes = exes.concat(await findExes(fullPath))
                } else if (file.name.toLowerCase().endsWith('.exe')) {
                  exes.push(fullPath)
                }
              }
            } catch (error) {
              logError(
                `Error finding .exe files in ${dir}: ${error}`,
                LogPrefix.Zoom
              )
            }
            return exes
          }
          const exes = (await findExes(installPath))
            .map((f) => relative(installPath, f))
            .filter((name) => !/setup|unins|redist/i.test(name))

          if (exes.length === 1) {
            finalExecutable = exes[0]
          } else if (exes.length > 1) {
            // Try to find an exe with the game's name in it
            const gameInfo = this.getGameInfo()
            const gameName = gameInfo.title
              .toLowerCase()
              .replace(/[^a-z0-9]/g, '')
            const bestMatch = exes.find((exe) =>
              exe
                .toLowerCase()
                .replace(/[^a-z0-9]/g, '')
                .includes(gameName)
            )
            if (bestMatch) {
              finalExecutable = bestMatch
            } else {
              // As a fallback, pick the largest exe
              let largestSize = 0
              for (const exe of exes) {
                const exePath = join(installPath, exe)
                const stats = fs.statSync(exePath)
                if (stats.size > largestSize) {
                  largestSize = stats.size
                  finalExecutable = exe
                }
              }
            }
          }
        }
      }
    } else {
      finalExecutable = executable
    }

    // Extras are not installers: keep them next to the game files
    if (selection.extras.length) {
      const extrasDir = join(installPath, 'extras')
      await fs.promises.mkdir(extrasDir, { recursive: true })

      for (const extra of selection.extras) {
        const source = join(downloadRoot, extra.filename)
        if (existsSync(source)) {
          await fs.promises.copyFile(source, join(extrasDir, extra.filename))
        }
      }
    }

    libraryManagerMap['zoom'].saveInstalledFileIds(
      this.id,
      installPlatform,
      selectedFileIds
    )

    await rm(downloadRoot, { recursive: true, force: true })
    if (!finalExecutable) {
      logError(['Could not find executable for', this.id], LogPrefix.Zoom)
      showDialogBoxModalAuto({
        title: t('box.error.executableNotFound', 'Executable not found'),
        message: t(
          'box.error.executableNotFoundMessage',
          'Heroic could not find the executable for this game. Please set it manually in the game settings.'
        ),
        type: 'ERROR'
      })
    }

    const installedData: InstalledInfo = {
      platform: finalInstallPlatform,
      executable: finalExecutable.replace('{app}', installPath),
      install_path: installPath,
      isDosbox,
      dosboxConf,
      install_size: getFileSize(totalSize), // This might need to be the actual installed size, not just installer size
      install_size_bytes: totalSize,
      is_dlc: false,
      version: '1.0', // Placeholder, ideally extracted from installer or API
      appName: this.id,
      installedDLCs: [],
      language: installLanguage,
      versionEtag: '',
      buildId: '',
      pinnedVersion: false
    }
    const array = installedGamesStore.get('installed', [])
    array.push(installedData)
    installedGamesStore.set('installed', array)
    libraryManagerMap['zoom'].refresh()
    const libraryGame = this.getGameInfo()
    if (libraryGame) {
      libraryGame.is_installed = true
      libraryGame.install = installedData
      libraryManagerMap['zoom'].updateGameInLibrary(libraryGame)
      libraryStore.set(
        'games',
        libraryStore
          .get('games', [])
          .map((g) => (g.app_name === this.id ? libraryGame : g))
      )
    }

    logInfo(`Installation of ${this.id} completed.`, LogPrefix.Zoom)
    return { status: 'done' }
  }

  isNative(): boolean {
    const gameInfo = this.getGameInfo()
    if (isWindows) {
      return true
    }

    if (isMac && gameInfo.install.platform === 'osx') {
      return true
    }

    if (isLinux && gameInfo.install.platform === 'linux') {
      return true
    }

    return false
  }

  async addShortcuts(fromMenu?: boolean) {
    return addShortcutsUtil(this, fromMenu)
  }

  async removeShortcuts() {
    return removeShortcutsUtil(this)
  }

  async launch(
    logWriter: LogWriter,
    launchArguments?: LaunchOption,
    args: string[] = []
  ): Promise<boolean> {
    const gameSettings = await this.getSettings()
    const gameInfo = this.getGameInfo()

    if (
      !gameInfo.install ||
      !gameInfo.install.install_path ||
      !gameInfo.install.platform ||
      !gameInfo.install.executable
    ) {
      logError(`Missing install info for ${this.id}`, LogPrefix.Zoom)
      return false
    }

    if (!existsSync(gameInfo.install.install_path)) {
      errorHandler('appears to be deleted', this.id, 'zoom')
      return false
    }

    const {
      success: launchPrepSuccess,
      failureReason: launchPrepFailReason,
      rpcClient,
      mangoHudCommand,
      gameScopeCommand,
      gameModeBin,
      steamRuntime
    } = await prepareLaunch(gameSettings, logWriter, gameInfo, this.isNative())
    if (!launchPrepSuccess) {
      logWriter.logError(['Launch aborted:', launchPrepFailReason])
      launchCleanup(rpcClient)
      showDialogBoxModalAuto({
        title: t('box.error.launchAborted', 'Launch aborted'),
        message: launchPrepFailReason!,
        type: 'ERROR'
      })
      return false
    }

    const commandEnv = {
      ...process.env,
      ...setupWrapperEnvVars({ appName: this.id, appRunner: 'zoom' }),
      // Known fixes provide defaults; user-configured env variables must win
      ...getKnownFixesEnvVariables(this.id, 'zoom'),
      ...(isWindows
        ? {}
        : setupEnvVars(gameSettings, gameInfo.install.install_path))
    }

    const wrappers = setupWrappers(
      gameSettings,
      mangoHudCommand,
      gameModeBin,
      gameScopeCommand,
      steamRuntimeForWrappers(this.isNative(), steamRuntime)
    )

    const launchArgumentsArgs =
      launchArguments &&
      (launchArguments.type === undefined || launchArguments.type === 'basic')
        ? launchArguments.parameters
        : ''

    const commandParts = [
      ...shlex.split(launchArgumentsArgs),
      ...shlex.split(gameSettings.launcherArgs ?? ''),
      ...args
    ]

    if (gameInfo.install.isDosbox && gameInfo.install.dosboxConf) {
      gameInfo.install.dosboxConf.forEach((conf) => {
        commandParts.push('-conf', conf)
      })
    }

    sendGameStatusUpdate({
      appName: this.id,
      runner: 'zoom',
      status: 'playing'
    })

    if (this.isNative()) {
      const isNativeDosbox = this.isNative() && gameInfo.install.isDosbox
      const { error, abort } = await callRunner(
        commandParts,
        {
          name: 'zoom',
          logPrefix: LogPrefix.Zoom,
          bin: gameInfo.install.executable,
          dir: isNativeDosbox ? undefined : gameInfo.install.install_path
        },
        {
          env: commandEnv,
          wrappers,
          logMessagePrefix: `Launching ${gameInfo.title}`,
          logWriters: [logWriter],
          abortId: this.id,
          cwd: gameInfo.install.install_path
        }
      )

      launchCleanup(rpcClient)

      if (abort) {
        return true
      }

      if (error) {
        logError(['Error launching game:', error], LogPrefix.Zoom)
      }

      return !error
    } else {
      const {
        success: wineLaunchPrepSuccess,
        failureReason: wineLaunchPrepFailReason,
        envVars
      } = await prepareWineLaunch(this, logWriter)

      if (!wineLaunchPrepSuccess) {
        logWriter.logError(['Launch aborted:', wineLaunchPrepFailReason])
        launchCleanup(rpcClient)
        showDialogBoxModalAuto({
          title: t('box.error.launchAborted', 'Launch aborted'),
          message: wineLaunchPrepFailReason!,
          type: 'ERROR'
        })
        return false
      }

      let executable = gameSettings.targetExe || gameInfo.install.executable
      let batchArgs: string[] = []
      let batchFolder: string | undefined

      // Installs made before the launcher preference stored scummvm.exe
      // directly; prefer the packaged .bat launcher when one exists.
      if (
        !gameSettings.targetExe &&
        /scummvm(\.exe)?$/i.test(basename(executable))
      ) {
        try {
          const launcher = findBatchLauncher(gameInfo.install.install_path)
          if (launcher) {
            executable = launcher
          }
        } catch (error) {
          logWarning(`Could not read launchers: ${error}`, LogPrefix.Zoom)
        }
      }

      // Archives sometimes ship a launcher whose case does not match the
      // extracted folders (ScummVM/ vs scummvm/). Resolve it before any path
      // is used as cwd; Linux lookups are case-sensitive.
      if (!isAbsolute(executable)) {
        executable =
          resolveCaseInsensitivePath(
            gameInfo.install.install_path,
            executable
          ) ?? executable
      }

      // Batch launchers contain spaces and quote their own arguments, so
      // parse them and run the real target instead of going through cmd. The
      // batch folder stays the working directory, matching cmd semantics for
      // relative paths passed by the launcher.
      if (executable.toLowerCase().endsWith('.bat')) {
        const launcherPath = isAbsolute(executable)
          ? executable
          : join(gameInfo.install.install_path, executable)
        batchFolder = dirname(launcherPath)
        try {
          const content = await fs.promises.readFile(launcherPath, 'utf8')
          const parsed = parseBatchLauncher(content)
          if (parsed) {
            executable = isAbsolute(parsed.executable)
              ? parsed.executable
              : (resolveCaseInsensitivePath(
                  gameInfo.install.install_path,
                  parsed.executable
                ) ?? parsed.executable)
            batchArgs = parsed.args
          } else {
            logWarning(
              'Could not parse the batch launcher, running it directly',
              LogPrefix.Zoom
            )
          }
        } catch (error) {
          logWarning(`Could not read launcher: ${error}`, LogPrefix.Zoom)
        }
      }
      const startFolder =
        batchFolder ??
        (isAbsolute(executable)
          ? dirname(executable)
          : dirname(join(gameInfo.install.install_path, executable)))

      if (await isUmuSupported(gameSettings)) {
        const gameId =
          gameSettings.umuGameId?.trim() ||
          (await getUmuId(gameInfo.app_name, gameInfo.runner))
        if (gameId) {
          commandEnv['GAMEID'] = gameId
        }
      }

      // A parsed launcher keeps its relative path so subfolders resolve. An
      // unparsed batch is handed to Wine as-is, never through cmd.
      const executableParts = batchFolder
        ? [executable, ...batchArgs, ...commandParts]
        : [basename(executable), ...commandParts]

      const result = await runWineCommand({
        commandParts: executableParts,
        gameSettings,
        gameInstallPath: gameInfo.install.install_path,
        installFolderName: gameInfo.folder_name,
        protonVerb: 'waitforexitandrun',
        startFolder,
        options: {
          env: { ...commandEnv, ...envVars },
          wrappers,
          logMessagePrefix: `Launching ${gameInfo.title}`,
          logWriters: [logWriter],
          abortId: this.id
        }
      })

      const hasError = result.code !== 0 && result.stderr

      if (hasError) {
        logError(['Error launching game:', result.stderr], LogPrefix.Zoom)
      }

      launchCleanup(rpcClient)

      return !hasError
    }
  }

  async moveInstall(
    newInstallPath: string
  ): Promise<{ status: 'done' } | { status: 'error'; error: string }> {
    const gameInfo = this.getGameInfo()
    logInfo(`Moving ${gameInfo.title} to ${newInstallPath}`, LogPrefix.Zoom)

    const moveImpl = isWindows ? moveOnWindows : moveOnUnix
    const moveResult = await moveImpl(newInstallPath, gameInfo)

    if (moveResult.status === 'error') {
      logError(
        [
          'Error moving',
          gameInfo.title,
          'to',
          newInstallPath,
          moveResult.error
        ],
        LogPrefix.Zoom
      )
      return { status: 'error', error: moveResult.error }
    }

    await libraryManagerMap['zoom'].changeGameInstallPath(
      this.id,
      moveResult.installPath
    )
    return { status: 'done' }
  }

  async repair(): Promise<ExecResult> {
    logWarning(`Repair not implemented for Zoom: ${this.id}`, LogPrefix.Zoom)
    return { stdout: '', stderr: 'Repair not implemented' }
  }

  async syncSaves(): Promise<CloudSyncResult> {
    logWarning(
      `Sync saves not implemented for Zoom: ${this.id}`,
      LogPrefix.Zoom
    )
    return {
      appName: this.id,
      runner: 'zoom',
      state: 'failed',
      reason: 'not-supported',
      output: 'Sync saves not implemented'
    }
  }

  async uninstall(): Promise<ExecResult> {
    const array = installedGamesStore.get('installed', [])
    const index = array.findIndex((game) => game.appName === this.id)
    if (index === -1) {
      throw Error("Game isn't installed")
    }

    const [object] = array.splice(index, 1)
    logInfo(['Removing', object.install_path], LogPrefix.Zoom)

    if (existsSync(object.install_path)) {
      rmSync(object.install_path, { recursive: true })
    }
    installedGamesStore.set('installed', array)
    libraryManagerMap['zoom'].refresh()
    const gameInfo = this.getGameInfo()
    gameInfo.is_installed = false
    gameInfo.install = { is_dlc: false }
    await removeShortcutsUtil(this)
    await removeNonSteamGame(this)
    sendFrontendMessage('pushGameToLibrary', gameInfo)
    return { stdout: 'Uninstalled', stderr: '' }
  }

  async update(): Promise<{ status: 'done' | 'error'; error?: string }> {
    logWarning(`Update not implemented for Zoom: ${this.id}`, LogPrefix.Zoom)
    return { status: 'error', error: 'Update not implemented' }
  }

  async forceUninstall(): Promise<void> {
    const installed = installedGamesStore.get('installed', [])
    const newInstalled = installed.filter((g) => g.appName !== this.id)
    installedGamesStore.set('installed', newInstalled)
    libraryManagerMap['zoom'].refresh()
    const gameInfo = this.getGameInfo()
    gameInfo.is_installed = false
    gameInfo.install = { is_dlc: false }
    sendFrontendMessage('pushGameToLibrary', gameInfo)
  }

  async stop(): Promise<void> {
    logInfo(`Stopping ${this.id}`, LogPrefix.Zoom)
    const isNative = this.isNative()

    if (stopNeedsWineShutdown(isNative)) {
      const gameSettings = await this.getSettings()
      try {
        await shutdownWine(gameSettings)
      } catch (error) {
        logError(['Error shutting down Wine:', error], LogPrefix.Zoom)
      }
    } else if (isLinux) {
      const gameInfo = this.getGameInfo()
      const { executable, install_path: installPath } = gameInfo.install

      if (executable && installPath) {
        const killed = stopNativeGame(executable, installPath)
        if (killed.length) {
          logInfo(
            `Stopped ${killed.length} native process(es) for ${this.id}`,
            LogPrefix.Zoom
          )
        }
      }
    }

    sendGameStatusUpdate(stoppedGameStatus(this.id))
  }

  async isGameAvailable(): Promise<boolean> {
    const info = this.getGameInfo()
    if (!info || !info.is_installed || !info.install.install_path) {
      return false
    }
    return existsSync(info.install.install_path)
  }
}
