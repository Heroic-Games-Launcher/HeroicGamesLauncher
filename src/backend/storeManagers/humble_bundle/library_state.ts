import { InstallInfo, GameInfo, InstallPlatform } from 'common/types'
import {
  HumbleInstalledInfo,
  HumbleInstallPlatform
} from 'common/types/humble_bundle'
import { logError, logInfo, LogPrefix, logWarning } from 'backend/logger'
import { sendFrontendMessage } from 'backend/ipc'
import { getFileSize } from 'backend/utils'
import { fetchOrderMap } from './api'
import { Download, DownloadFile, Order, Subproduct } from './constants'
import {
  gridImageCache,
  installedStore,
  libraryStore,
  ordersCache
} from './electronStores'

const library = new Map<string, GameInfo>()
const installedGames = new Map<string, HumbleInstalledInfo>()
const cachedSubproducts = new Map<
  string,
  { order: Order; subproduct: Subproduct }
>()
const artworkAttempts = new Set<string>()

function isMacUsable(): boolean {
  return process.platform === 'darwin' && process.arch !== 'arm64'
}

function hasWindowsDownload(subproduct: Subproduct): boolean {
  return Boolean(
    subproduct.downloads?.some(
      (download) =>
        download.platform === 'windows' && download.download_struct?.length > 0
    )
  )
}

function hasMacDownload(subproduct: Subproduct): boolean {
  return Boolean(
    subproduct.downloads?.some(
      (download) =>
        (download.platform === 'mac' || download.platform === 'osx') &&
        download.download_struct?.length > 0
    )
  )
}

function isInstallable(subproduct: Subproduct): boolean {
  return (
    hasWindowsDownload(subproduct) ||
    (isMacUsable() && hasMacDownload(subproduct))
  )
}

function toHumblePlatform(
  platform?: InstallPlatform | HumbleInstallPlatform
): HumbleInstallPlatform {
  switch (`${platform ?? ''}`.toLowerCase()) {
    case 'mac':
    case 'osx':
    case 'darwin':
      return 'osx'
    case 'linux':
      return 'linux'
    default:
      return 'windows'
  }
}

function pickDownload(
  subproduct: Subproduct,
  platform: HumbleInstallPlatform = 'windows'
):
  | {
      download: Download
      struct: DownloadFile
      platform: HumbleInstallPlatform
    }
  | undefined {
  const matcher =
    platform === 'osx'
      ? (download: Download) =>
          (download.platform === 'mac' || download.platform === 'osx') &&
          download.download_struct?.length > 0
      : (download: Download) =>
          download.platform === 'windows' &&
          download.download_struct?.length > 0

  let download = subproduct.downloads?.find(matcher)
  let resolvedPlatform = platform

  if (!download && platform === 'osx' && isMacUsable()) {
    download = subproduct.downloads?.find(
      (entry) =>
        entry.platform === 'windows' && entry.download_struct?.length > 0
    )
    resolvedPlatform = 'windows'
  }

  if (!download && platform !== 'osx' && isMacUsable()) {
    download = subproduct.downloads?.find(
      (entry) =>
        (entry.platform === 'mac' || entry.platform === 'osx') &&
        entry.download_struct?.length > 0
    )
    resolvedPlatform = 'osx'
  }

  const struct = download?.download_struct?.find((entry) => entry.url?.web)
  if (!download || !struct) {
    return undefined
  }

  return { download, struct, platform: resolvedPlatform }
}

function cacheOrders(orders: Order[]) {
  cachedSubproducts.clear()
  for (const order of orders) {
    for (const subproduct of order.subproducts ?? []) {
      if (!isInstallable(subproduct)) {
        continue
      }
      if (cachedSubproducts.has(subproduct.machine_name)) {
        continue
      }
      cachedSubproducts.set(subproduct.machine_name, { order, subproduct })
    }
  }
}

function buildGameInfo(appName: string): GameInfo | undefined {
  const entry = cachedSubproducts.get(appName)
  if (!entry) {
    return undefined
  }

  const { order, subproduct } = entry
  const installed = installedGames.get(appName)
  const preferred = pickDownload(
    subproduct,
    installed?.platform ?? (isMacUsable() ? 'osx' : 'windows')
  )
  if (!preferred) {
    return undefined
  }

  const artwork = gridImageCache.get(appName) ?? subproduct.icon ?? ''
  const description =
    subproduct.display_item?.['description-text'] || subproduct.human_name

  return {
    runner: 'humble-bundle',
    app_name: subproduct.machine_name,
    art_cover: artwork,
    art_square: artwork,
    art_background: artwork,
    art_logo: subproduct.icon ?? undefined,
    folder_name: subproduct.machine_name,
    install: installed
      ? {
          platform: installed.platform,
          executable: installed.executable,
          install_path: installed.install_path,
          install_size: getFileSize(installed.install_size),
          version: installed.version,
          is_dlc: false,
          appName,
          installedDLCs: []
        }
      : { is_dlc: false },
    is_installed: Boolean(installed),
    is_mac_native: isMacUsable() && hasMacDownload(subproduct),
    is_linux_native: false,
    save_folder: '',
    canRunOffline: true,
    title: subproduct.human_name,
    description,
    extra: {
      about: {
        description,
        shortDescription: description
      },
      reqs: [],
      genres: [],
      releaseDate: order.created
    }
  }
}

function persistLibrary() {
  libraryStore.set('games', Array.from(library.values()))
}

function rebuildLibrary() {
  library.clear()
  for (const appName of cachedSubproducts.keys()) {
    const info = buildGameInfo(appName)
    if (info) {
      library.set(appName, info)
    }
  }
  persistLibrary()
}

export function loadState() {
  installedGames.clear()
  for (const item of installedStore.get('installed', [])) {
    installedGames.set(item.app_name, item)
  }

  const orders = ordersCache.get('orders')
  if (orders) {
    cacheOrders(Object.values(orders))
  }

  rebuildLibrary()
  logInfo(
    ['Loaded', `${library.size}`, 'Humble games from cache'],
    LogPrefix.HumbleBundle
  )
}

export async function refreshOrders(): Promise<void> {
  const orders = await fetchOrderMap()
  ordersCache.set('orders', orders)
  cacheOrders(Object.values(orders))
  rebuildLibrary()
  logInfo(
    ['Loaded', `${library.size}`, 'Humble DRM-free games'],
    LogPrefix.HumbleBundle
  )
  void enrichArtwork()
}

export function getGameInfo(appName: string): GameInfo | undefined {
  return library.get(appName) ?? buildGameInfo(appName)
}

export function getCachedSubproduct(appName: string) {
  return cachedSubproducts.get(appName)
}

export function getInstalled(appName: string): HumbleInstalledInfo | undefined {
  return installedGames.get(appName)
}

export function persistInstalled(info: HumbleInstalledInfo) {
  installedGames.set(info.app_name, info)
  installedStore.set('installed', Array.from(installedGames.values()))
}

export function removeInstalled(appName: string) {
  installedGames.delete(appName)
  installedStore.set('installed', Array.from(installedGames.values()))
}

export function updateLibraryEntry(appName: string) {
  const info = buildGameInfo(appName)
  if (info) {
    library.set(appName, info)
  }
  persistLibrary()
}

export function changeInstallPath(appName: string, newPath: string) {
  const installed = installedGames.get(appName)
  if (!installed) {
    logWarning(
      `Cannot change install path: no record of ${appName}`,
      LogPrefix.HumbleBundle
    )
    return
  }
  installed.install_path = newPath
  persistInstalled(installed)
  updateLibraryEntry(appName)
}

export function listUpdateableGames(): string[] {
  const updates: string[] = []
  for (const [appName, installed] of installedGames.entries()) {
    const entry = cachedSubproducts.get(appName)
    if (!entry) {
      continue
    }
    const preferred = pickDownload(entry.subproduct, installed.platform)
    if (preferred?.struct.md5 && preferred.struct.md5 !== installed.md5) {
      updates.push(appName)
    }
  }
  return updates
}

export function getInstallInfo(
  appName: string,
  installPlatform?: InstallPlatform | HumbleInstallPlatform
): InstallInfo | undefined {
  const entry = cachedSubproducts.get(appName)
  if (!entry) {
    return undefined
  }

  const platform = toHumblePlatform(installPlatform)
  const preferred = pickDownload(entry.subproduct, platform)
  if (!preferred) {
    return undefined
  }

  const downloadSize = preferred.struct.file_size || 0

  return {
    manifest: {
      download_size: downloadSize,
      disk_size: downloadSize,
      app_name: appName
    },
    game: {
      id: appName,
      version: preferred.struct.md5?.slice(0, 8) || '',
      cloud_saves_supported: false,
      external_activation: '',
      app_name: appName,
      is_dlc: false,
      launch_options: [],
      path: '',
      owned_dlc: [],
      platform_versions: { Windows: '' },
      title: entry.subproduct.human_name
    }
  }
}

export function getDownloadForApp(
  appName: string,
  platform: HumbleInstallPlatform
) {
  const entry = cachedSubproducts.get(appName)
  if (!entry) {
    return undefined
  }
  return pickDownload(entry.subproduct, platform)
}

async function searchImage(title: string): Promise<string | undefined> {
  try {
    const response = await fetch(
      `https://steamgrid.usebottles.com/api/search/${encodeURIComponent(title)}`,
      { signal: AbortSignal.timeout(5000) }
    )
    if (!response.ok) {
      return undefined
    }
    const image = (await response.json()) as unknown
    return typeof image === 'string' && image.startsWith('http')
      ? image
      : undefined
  } catch {
    return undefined
  }
}

async function enrichArtwork() {
  const pending = Array.from(cachedSubproducts.values()).filter(
    ({ subproduct }) =>
      !gridImageCache.get(subproduct.machine_name) &&
      !artworkAttempts.has(subproduct.machine_name)
  )

  if (!pending.length) {
    return
  }

  const concurrency = 4
  for (let index = 0; index < pending.length; index += concurrency) {
    const batch = pending.slice(index, index + concurrency)
    await Promise.all(
      batch.map(async ({ subproduct }) => {
        artworkAttempts.add(subproduct.machine_name)
        const image = await searchImage(subproduct.human_name)
        if (image) {
          gridImageCache.set(subproduct.machine_name, image)
        }
      })
    )
  }

  rebuildLibrary()
  sendFrontendMessage('refreshLibrary')
}

export function logMissingSubproduct(appName: string) {
  logError(
    ['Could not find Humble subproduct', appName],
    LogPrefix.HumbleBundle
  )
}
