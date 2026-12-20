import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { logInfo, logWarning, LogPrefix } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import { isLinux, isMac, isWindows } from 'backend/constants/environment'
import { GlobalConfig } from 'backend/config'
import { isSteamRunning } from 'backend/shortcuts/nonesteamgame/steamProcess'
import type {
  AureliaworksChange,
  AureliaworksResult,
  AureliaworksSettings,
  AureliaworksUpdate
} from 'common/types/steam'
import { runAureliaLocal } from './aurelia'
import type { AureliaAureliaworksResponse } from './aurelia_types'

const COMMAND = ['config', 'aureliaworks']

// Same release Aurelia's --install uses
const RELEASE_API =
  'https://api.github.com/repos/Aurelia-Steam/aureliaworks/releases/latest'

// Release assets and their installed paths
const LINUX_FILES = [
  ['aureliaworks_linux_x86_64.so', 'sdk64/steamclient.so'],
  ['aureliaworks_linux_i686.so', 'sdk32/steamclient.so']
]
const WINE_FILES = [
  ['aureliaworks_windows_x86_64.dll', 'win64/steamclient64.dll'],
  ['aureliaworks-host.exe', 'win64/aureliaworks-host.exe']
]

/** Hashes by file name from SHA256SUMS. */
export function parseSums(sums: string): Map<string, string> {
  const hashes = new Map<string, string>()
  for (const line of sums.split('\n')) {
    const [hash, name] = line.trim().split(/\s+\*?/)
    if (hash && name) hashes.set(name, hash.toLowerCase())
  }
  return hashes
}

/** Does any installed file differ? */
export function libraryOutdated(
  sums: Map<string, string>,
  installed: Map<string, string | undefined>,
  linux: boolean
): boolean {
  return [...(linux ? LINUX_FILES : []), ...WINE_FILES].some(
    ([asset, path]) => sums.get(asset) !== installed.get(path)
  )
}

function toSettings(
  response: AureliaAureliaworksResponse
): AureliaworksSettings {
  return {
    mode: response.aureliaworks_mode,
    steamInstall: response.aureliaworks_steam_install,
    allowedGames: (response.aureliaworks_allowed_protected ?? []).map(String)
  }
}

/** Command line arguments for a change. */
export function aureliaworksArgs(change: AureliaworksChange): string[] {
  const args: string[] = []
  if (change.mode) args.push(change.mode)
  if (change.install) args.push('--install')
  if (change.steamInstall) args.push('--steam-install', change.steamInstall)
  if (change.allow) args.push('--allow', change.allow)
  if (change.disallow) args.push('--disallow', change.disallow)
  // Heroic's dialog already asked
  if (change.allow) args.push('--yes')
  return args
}

/** Undefined when Aurelia lacks aureliaworks. */
export async function getAureliaworksSettings(): Promise<
  AureliaworksSettings | undefined
> {
  if (isWindows) return undefined
  try {
    return toSettings(
      await runAureliaLocal<AureliaAureliaworksResponse>(COMMAND)
    )
  } catch (error) {
    // Older builds lack the command
    if (!String(error).includes('unrecognized subcommand')) {
      logWarning(
        ['Unable to read the aureliaworks settings', error],
        LogPrefix.Steam
      )
    }
    return undefined
  }
}

/** Would a launch use aureliaworks now? */
export async function aureliaworksActive(): Promise<boolean> {
  // Windows runs games natively, without Wine
  if (!isLinux && !isMac) return false
  const mode = (await getAureliaworksSettings())?.mode
  if (mode !== 'auto') return mode === 'on'
  const { defaultSteamPath } = GlobalConfig.get().getSettings()
  return !isSteamRunning(defaultSteamPath.replaceAll("'", ''))
}

// Until Aurelia reports it (Aurelia #230)
/** Undefined when the check fails. */
export async function checkAureliaworksUpdate(): Promise<
  AureliaworksUpdate | undefined
> {
  if (!isLinux && !isMac) return undefined
  try {
    const { effective_path: dir } =
      await runAureliaLocal<AureliaAureliaworksResponse>(COMMAND)
    if (!dir) return undefined
    const { data: release } = await axiosClient.get<{
      tag_name: string
      assets: { name: string; browser_download_url: string }[]
    }>(RELEASE_API)
    const sumsUrl = release.assets.find(
      (asset) => asset.name === 'SHA256SUMS'
    )?.browser_download_url
    if (!sumsUrl) return undefined
    const { data: sums } = await axiosClient.get<string>(sumsUrl, {
      responseType: 'text'
    })
    // Aurelia keeps a hash beside each file
    const installed = new Map<string, string | undefined>()
    for (const [, path] of [...LINUX_FILES, ...WINE_FILES]) {
      const hash = await readFile(join(dir, `${path}.sha256`), 'utf8').catch(
        () => undefined
      )
      installed.set(path, hash?.trim().toLowerCase())
    }
    return {
      latest: release.tag_name,
      available: libraryOutdated(parseSums(sums), installed, isLinux)
    }
  } catch (error) {
    logWarning(
      ['Unable to check for an aureliaworks update', error],
      LogPrefix.Steam
    )
    return undefined
  }
}

/** Applies from the next launch. */
export async function setAureliaworksSettings(
  change: AureliaworksChange
): Promise<AureliaworksResult> {
  const args = aureliaworksArgs(change)
  try {
    const response = await runAureliaLocal<AureliaAureliaworksResponse>([
      ...COMMAND,
      ...args
    ])
    logInfo(['aureliaworks settings changed:', args.join(' ')], LogPrefix.Steam)
    return {
      settings: toSettings(response),
      release: response.release ?? undefined
    }
  } catch (error) {
    logWarning(
      ['Unable to change the aureliaworks settings', error],
      LogPrefix.Steam
    )
    return { error: error instanceof Error ? error.message : String(error) }
  }
}
