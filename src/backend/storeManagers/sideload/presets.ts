import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync
} from 'graceful-fs'
import { dirname, extname, join } from 'path'
import { pathToFileURL } from 'url'

import {
  SIDELOAD_PRESETS,
  getPresetInstallerArgs,
  getSideloadPreset,
  getSideloadPresetAppName,
  type SideloadPreset,
  type SideloadPresetArtwork,
  type SideloadPresetLauncher
} from 'common/sideload_presets'
import { GameConfig } from 'backend/game_config'
import { runWineCommand } from 'backend/launcher'
import {
  createGameLogWriter,
  logInfo,
  logWarning,
  LogPrefix
} from 'backend/logger'
import { sendFrontendMessage } from 'backend/ipc'
import { downloadFile, spawnAsync } from 'backend/utils'
import { isWindows } from 'backend/constants/environment'
import { getPresetCandidatePaths, getPresetSearchRoots } from './preset_paths'
import {
  gamesConfigPath,
  publicDir,
  toolsPath,
  legacyUserDataPath
} from 'backend/constants/paths'

import { libraryStore } from './electronStores'

import type { GameSettings } from 'common/types'

const presetRedistFolder = join(toolsPath, 'redist', 'presets')
const presetArtworkFolder = join(legacyUserDataPath, 'sideload_presets', 'art')

// Vendor installers change over time. Re-download after a month so that a very
// old cached installer does not break the preset.
const installerCacheMaxAge = 30 * 24 * 60 * 60 * 1000

function getPreset(presetId: string): SideloadPreset {
  const preset = getSideloadPreset(presetId)
  if (!preset) {
    throw new Error(`Unknown SideLoad preset: ${presetId}`)
  }
  return preset
}

function getLauncherPreset(presetId: string): SideloadPreset & {
  launcher: SideloadPresetLauncher
} {
  const preset = getPreset(presetId)
  if (!preset.launcher) {
    throw new Error(`SideLoad preset "${presetId}" is not a launcher preset`)
  }
  return preset as SideloadPreset & { launcher: SideloadPresetLauncher }
}

interface SideloadPresetStatus {
  installed: boolean
  prefixExists: boolean
  prefix?: string
}

/**
 * Reads the prefix stored in the preset's own config file without creating a
 * config or falling back to the shared default prefix. GameConfig.get() starts
 * an asynchronous load, so reading `config` immediately could report the
 * shared prefix as if it belonged to the preset.
 */
function getConfiguredPresetPrefix(appName: string): string | undefined {
  const configPath = join(gamesConfigPath, `${appName}.json`)
  if (!existsSync(configPath)) {
    return undefined
  }

  try {
    return getPresetWinePrefix(
      JSON.parse(readFileSync(configPath, 'utf-8')),
      appName
    )
  } catch {
    return undefined
  }
}

export function getPresetWinePrefix(
  config: unknown,
  appName: string
): string | undefined {
  if (!config || typeof config !== 'object') {
    return undefined
  }

  const gameConfig = (config as Record<string, unknown>)[appName]
  if (!gameConfig || typeof gameConfig !== 'object') {
    return undefined
  }

  const prefix = (gameConfig as Record<string, unknown>).winePrefix
  return typeof prefix === 'string' ? prefix : undefined
}

/**
 * Whether a preset is already in the library and whether its prefix still
 * exists on disk. Used by the preset picker to show the "Installed" badge and
 * warn before reusing a prefix.
 */
export function getPresetStatuses(): Record<string, SideloadPresetStatus> {
  const games = libraryStore.get('games', [])
  const statuses: Record<string, SideloadPresetStatus> = {}

  for (const preset of SIDELOAD_PRESETS) {
    const appName = getSideloadPresetAppName(preset)
    const installed = games.some(
      (game) => game.presetId === preset.id || game.app_name === appName
    )
    const prefix = getConfiguredPresetPrefix(appName)
    const prefixExists = Boolean(
      prefix && prefix !== '...' && existsSync(prefix)
    )

    statuses[preset.id] = {
      installed,
      prefixExists,
      prefix: prefixExists ? prefix : undefined
    }
  }

  return statuses
}

function getPresetInstallerPath(preset: SideloadPreset): string {
  return join(
    presetRedistFolder,
    preset.id,
    preset.launcher?.installer.fileName ?? 'installer.exe'
  )
}

/**
 * Downloads the official installer for a launcher preset, if it is not cached
 * yet. The download goes straight from the vendor's endpoint to Heroic's tools
 * folder so that nothing third-party is bundled with the app.
 */
export async function downloadPresetInstaller(
  presetId: string
): Promise<{ installerPath: string }> {
  const preset = getLauncherPreset(presetId)
  const installerPath = getPresetInstallerPath(preset)

  if (existsSync(installerPath)) {
    const installerStat = statSync(installerPath)
    const isFresh =
      installerStat.size > 0 &&
      Date.now() - installerStat.mtimeMs < installerCacheMaxAge
    if (isFresh) {
      return { installerPath }
    }
  }

  mkdirSync(dirname(installerPath), { recursive: true })
  logInfo(
    `Downloading ${preset.title} installer from ${preset.launcher.installer.url}`,
    LogPrefix.DownloadManager
  )

  // Download to a temporary file first so that an interrupted download never
  // leaves a partially written installer in the cache.
  const downloadPath = `${installerPath}.partial`
  rmSync(downloadPath, { force: true })

  try {
    await downloadFile({
      url: preset.launcher.installer.url,
      dest: downloadPath,
      progressCallback: (_downloadedBytes, _speed, progress) => {
        sendFrontendMessage('presetDownloadProgress', {
          presetId: preset.id,
          progress: Math.max(0, Math.min(100, progress))
        })
      }
    })

    if (!existsSync(downloadPath) || statSync(downloadPath).size === 0) {
      throw new Error(`Installer download failed for ${preset.title}`)
    }

    rmSync(installerPath, { force: true })
    renameSync(downloadPath, installerPath)
  } catch (error) {
    rmSync(downloadPath, { force: true })
    throw error
  }

  return { installerPath }
}

async function getPresetGameSettings(
  preset: SideloadPreset
): Promise<GameSettings> {
  const appName = getSideloadPresetAppName(preset)
  const gameConfig = GameConfig.get(appName)
  return gameConfig.config ?? (await gameConfig.getSettings())
}

/**
 * Runs the cached installer: natively on Windows, through Wine/Proton
 * everywhere else. Installers run silently when the vendor documents the
 * flags; otherwise the regular interactive installer is used.
 */
export async function runPresetInstaller(
  presetId: string,
  silent = true
): Promise<{
  status: 'done' | 'error'
  error?: string
}> {
  const preset = getLauncherPreset(presetId)
  const installerPath = getPresetInstallerPath(preset)
  if (!existsSync(installerPath)) {
    return { status: 'error', error: 'installer-missing' }
  }

  const appName = getSideloadPresetAppName(preset)
  const { silentArgs, env = {} } = preset.launcher.installer
  const canInstallSilently = Boolean(silentArgs?.length)
  const args = getPresetInstallerArgs(preset, silent && canInstallSilently)
  const installerEnv = { ...process.env, ...env }
  const logWriter = await createGameLogWriter(appName, 'sideload', 'install')

  try {
    if (isWindows) {
      const result = await spawnAsync(
        installerPath,
        args,
        { env: installerEnv },
        (data) => logWriter.writeString(data)
      )
      // A null code means the installer was killed by a signal, which is a
      // failure too, so both branches treat anything but 0 the same way.
      if (result.code !== 0) {
        return {
          status: 'error',
          error: `installer-exit-${result.code ?? 'unknown'}`
        }
      }
      return { status: 'done' }
    }

    const gameSettings = await getPresetGameSettings(preset)
    if (!gameSettings?.wineVersion?.bin) {
      return { status: 'error', error: 'wine-not-configured' }
    }

    const result = await runWineCommand({
      gameSettings,
      commandParts: [installerPath, ...args],
      wait: true,
      protonVerb: 'waitforexitandrun',
      options: { logWriters: [logWriter], env }
    })

    if (result.code !== 0) {
      return {
        status: 'error',
        error: `installer-exit-${result.code ?? 'unknown'}`
      }
    }

    return { status: 'done' }
  } catch (error) {
    logWarning(
      `Failed to run ${preset.title} installer: ${String(error)}`,
      LogPrefix.Sideload
    )
    return { status: 'error', error: `${String(error)}` }
  }
}

function findExecutableInSearchRoots(
  preset: SideloadPreset,
  winePrefix: string | undefined
): string | null {
  const search = preset.launcher?.exeSearch
  if (!search) {
    return null
  }

  const roots = getPresetSearchRoots(preset, {
    isWindows,
    winePrefix,
    programFiles: process.env.ProgramFiles,
    programFilesX86: process.env['ProgramFiles(x86)']
  })

  for (const root of roots) {
    if (!existsSync(root)) {
      continue
    }

    const dirs = [root]
    try {
      for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          dirs.push(join(root, entry.name))
        }
      }
    } catch {
      // Root may be temporarily unreadable while the installer is writing.
    }

    for (const dir of dirs) {
      for (const name of search.names) {
        for (const candidate of [
          join(dir, name),
          join(dir, 'EA Desktop', name)
        ]) {
          if (existsSync(candidate)) {
            return candidate
          }
        }
      }
    }
  }

  return null
}

/**
 * Looks for the executable that the installer should have created. The
 * installer may still be finishing in the background, so retry a few times
 * before giving up.
 */
export async function detectPresetExecutable(
  presetId: string,
  attempts = 12,
  intervalMs = 500
): Promise<string | null> {
  const preset = getLauncherPreset(presetId)
  const gameSettings = await getPresetGameSettings(preset).catch(() => null)
  const candidates = getPresetCandidatePaths(preset, {
    isWindows,
    winePrefix: gameSettings?.winePrefix,
    programFiles: process.env.ProgramFiles,
    programFilesX86: process.env['ProgramFiles(x86)']
  })

  for (let attempt = 0; attempt < attempts; attempt++) {
    const searched = findExecutableInSearchRoots(
      preset,
      gameSettings?.winePrefix
    )
    if (searched) {
      logInfo(
        `Detected ${preset.title} executable at ${searched}`,
        LogPrefix.Sideload
      )
      return searched
    }

    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        logInfo(
          `Detected ${preset.title} executable at ${candidate}`,
          LogPrefix.Sideload
        )
        return candidate
      }
    }
    if (attempt < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, intervalMs))
    }
  }

  return null
}

/**
 * Copies the bundled preset artwork into the user data folder once and
 * returns `file://` URLs, which stay valid across Heroic updates.
 */
export function getPresetArtwork(presetId: string): SideloadPresetArtwork {
  const preset = getPreset(presetId)
  const artwork: SideloadPresetArtwork = { square: '', hero: '' }

  mkdirSync(presetArtworkFolder, { recursive: true })

  for (const kind of ['square', 'hero'] as const) {
    const fileName = preset.artwork[kind]
    const source = join(publicDir, 'presets', fileName)
    const destination = join(
      presetArtworkFolder,
      `${preset.id}-${kind}${extname(fileName)}`
    )

    if (!existsSync(destination)) {
      if (!existsSync(source)) {
        logWarning(
          `Missing bundled artwork for preset ${preset.id}: ${source}`,
          LogPrefix.Backend
        )
        continue
      }
      copyFileSync(source, destination)
    }

    artwork[kind] = pathToFileURL(destination).toString()
  }

  return artwork
}
