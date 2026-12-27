import { InstallInfo, GameInfo, InstallPlatform } from 'common/types'
import {
  HumbleDownloadFile,
  HumbleDownloadVariant,
  HumbleInstalledInfo,
  HumbleInstallPlatform,
  HumbleLibraryItem
} from 'common/types/humble_bundle'
import { logError, logInfo, LogPrefix, logWarning } from 'backend/logger'
import { sendFrontendMessage } from 'backend/ipc'
import { getFileSize } from 'backend/utils'
import { existsSync } from 'graceful-fs'
import { isAbsolute, join, relative } from 'path'
import { fetchItemDownloads, fetchLibraryItems } from './api'
import { findGameExecutable, isNativeLinuxExecutable } from './executable'
import {
  configStore,
  gridImageCache,
  installedStore,
  itemsCache,
  libraryStore
} from './electronStores'

const library = new Map<string, GameInfo>()
const installedGames = new Map<string, HumbleInstalledInfo>()
const libraryItems = new Map<string, HumbleLibraryItem>()
const artworkAttempts = new Set<string>()

const isMacHost = process.platform === 'darwin'
const isLinuxHost = process.platform === 'linux'

function platformMatches(
  variant: HumbleDownloadVariant,
  platform: HumbleInstallPlatform
): boolean {
  const value = variant.platform?.toLowerCase()
  if (platform === 'osx') {
    return value === 'mac' || value === 'osx'
  }
  if (platform === 'linux') {
    return value === 'linux'
  }
  return value === 'windows'
}

function variantPlatform(
  variant: HumbleDownloadVariant
): HumbleInstallPlatform {
  const value = variant.platform?.toLowerCase()
  if (value === 'mac' || value === 'osx') return 'osx'
  if (value === 'linux') return 'linux'
  return 'windows'
}

function hasVariant(
  item: HumbleLibraryItem,
  platform: HumbleInstallPlatform
): boolean {
  return item.downloads.some((variant) => platformMatches(variant, platform))
}

function defaultPlatform(item: HumbleLibraryItem): HumbleInstallPlatform {
  if (isMacHost && hasVariant(item, 'osx')) return 'osx'
  if (isLinuxHost && hasVariant(item, 'linux')) return 'linux'
  return 'windows'
}

function isInstallable(item: HumbleLibraryItem): boolean {
  return (
    hasVariant(item, 'windows') ||
    (isMacHost && hasVariant(item, 'osx')) ||
    (isLinuxHost && hasVariant(item, 'linux'))
  )
}

const STRUCT_PRIORITY: Record<HumbleInstallPlatform, string[]> = {
  windows: ['.zip', '.exe', '.msi'],
  osx: ['.dmg', '.pkg', '.mpkg', '.zip'],
  linux: [
    '.tar.gz',
    '.tar.xz',
    '.tar.bz2',
    '.tar',
    '.zip',
    '.sh',
    '.appimage',
    '.deb',
    '.rpm'
  ]
}

const KNOWN_EXTENSIONS = [
  '.tar.gz',
  '.tar.xz',
  '.tar.bz2',
  '.appimage',
  '.dmg',
  '.pkg',
  '.mpkg',
  '.msi',
  '.zip',
  '.exe',
  '.sh',
  '.deb',
  '.rpm',
  '.tar'
]

function structExtension(struct: HumbleDownloadFile): string {
  const name = (struct.url?.web || struct.name || '').toLowerCase()
  return KNOWN_EXTENSIONS.find((extension) => name.endsWith(extension)) ?? ''
}

function pickStruct(
  variant: HumbleDownloadVariant,
  platform: HumbleInstallPlatform
): HumbleDownloadFile | undefined {
  const structs = variant.downloadStruct ?? []
  const priority = STRUCT_PRIORITY[platform] ?? []
  let selected: HumbleDownloadFile | undefined
  let selectedIndex = priority.length

  for (const struct of structs) {
    const index = priority.indexOf(structExtension(struct))
    if (index >= 0 && index < selectedIndex) {
      selected = struct
      selectedIndex = index
    }
  }

  return selected ?? structs[0]
}

function pickVariant(
  item: HumbleLibraryItem,
  platform: HumbleInstallPlatform = 'windows'
): { variant: HumbleDownloadVariant; struct: HumbleDownloadFile } | undefined {
  let variant = item.downloads.find((entry) => platformMatches(entry, platform))

  if (!variant) {
    const fallback = defaultPlatform(item)
    if (fallback !== platform) {
      variant = item.downloads.find((entry) => platformMatches(entry, fallback))
    }
  }

  if (!variant) {
    return undefined
  }

  const struct = pickStruct(variant, variantPlatform(variant))
  if (!struct) {
    return undefined
  }
  return { variant, struct }
}

function buildGameInfo(appName: string): GameInfo | undefined {
  const item = libraryItems.get(appName)
  if (!item) {
    return undefined
  }

  const installed = installedGames.get(appName)
  const preferred = pickVariant(
    item,
    installed?.platform ?? defaultPlatform(item)
  )
  if (!preferred) {
    return undefined
  }

  const description = item.subTitle || item.title
  const artwork = gridImageCache.get(appName) ?? ''

  return {
    runner: 'humble-bundle',
    app_name: item.contentId,
    store_url: `https://www.humblebundle.com/store?search=${encodeURIComponent(item.title)}`,
    art_cover: artwork,
    art_square: artwork,
    art_background: artwork,
    folder_name: item.contentId,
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
    is_mac_native: isMacHost && hasVariant(item, 'osx'),
    is_linux_native: isLinuxHost && hasVariant(item, 'linux'),
    save_folder: '',
    canRunOffline: true,
    title: item.title,
    description,
    extra: {
      about: {
        description,
        shortDescription: description
      },
      reqs: [],
      genres: []
    }
  }
}

function persistLibrary() {
  libraryStore.set('games', Array.from(library.values()))
}

function rebuildLibrary() {
  library.clear()
  for (const appName of libraryItems.keys()) {
    const info = buildGameInfo(appName)
    if (info) {
      library.set(appName, info)
    }
  }
  persistLibrary()
}

function loadItems(items: HumbleLibraryItem[]) {
  libraryItems.clear()
  for (const item of items) {
    if (isInstallable(item)) {
      libraryItems.set(item.contentId, item)
    }
  }
  rebuildLibrary()
}

function isInstalledExecutableUsable(installed: HumbleInstalledInfo): boolean {
  if (!installed.executable || !existsSync(installed.executable)) {
    return false
  }
  if (installed.platform === 'linux') {
    return isNativeLinuxExecutable(installed.executable)
  }
  return true
}

function repairInstalledExecutables() {
  let changed = false

  for (const installed of installedGames.values()) {
    if (
      isInstalledExecutableUsable(installed) ||
      !existsSync(installed.install_path)
    ) {
      continue
    }

    const item = libraryItems.get(installed.app_name)
    const executable = findGameExecutable(
      installed.install_path,
      item?.title,
      installed.platform
    )
    if (executable && executable !== installed.executable) {
      installed.executable = executable
      changed = true
    }
  }

  if (changed) {
    installedStore.set('installed', Array.from(installedGames.values()))
    rebuildLibrary()
  }
}

export function loadState() {
  installedGames.clear()

  const installed = installedStore.get('installed', [])
  const legacyInstalled = configStore.get_nodefault('installed')
  if (!installed.length && legacyInstalled?.length) {
    installedStore.set('installed', legacyInstalled)
    configStore.delete('installed')
    for (const item of legacyInstalled) {
      installedGames.set(item.app_name, item)
    }
  } else {
    for (const item of installed) {
      installedGames.set(item.app_name, item)
    }
  }

  const cached = itemsCache.get('items')
  if (cached) {
    loadItems(cached)
  }

  repairInstalledExecutables()

  logInfo(
    ['Loaded', `${library.size}`, 'Humble games from cache'],
    LogPrefix.HumbleBundle
  )
}

export async function refreshLibrary(): Promise<void> {
  const items = await fetchLibraryItems()
  logInfo(
    ['Found', `${items.length}`, 'Humble DRM-free items'],
    LogPrefix.HumbleBundle
  )

  const concurrency = 4
  const detailed: HumbleLibraryItem[] = []
  for (let index = 0; index < items.length; index += concurrency) {
    const batch = items.slice(index, index + concurrency)
    const results = await Promise.all(
      batch.map(async (item) => {
        try {
          const downloads = await fetchItemDownloads(item.id)
          return downloads.length ? { ...item, downloads } : undefined
        } catch (error) {
          logWarning(
            [`Could not load Humble downloads for ${item.title}:`, error],
            LogPrefix.HumbleBundle
          )
          return undefined
        }
      })
    )
    for (const item of results) {
      if (item) {
        detailed.push(item)
      }
    }
  }

  itemsCache.set('items', detailed)
  loadItems(detailed)
  logInfo(
    ['Loaded', `${library.size}`, 'installable Humble games'],
    LogPrefix.HumbleBundle
  )
  void enrichArtwork()
}

export function getGameInfo(appName: string): GameInfo | undefined {
  return library.get(appName) ?? buildGameInfo(appName)
}

export function getLibraryItem(appName: string): HumbleLibraryItem | undefined {
  return libraryItems.get(appName)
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

  const previousInstallPath = installed.install_path
  installed.install_path = newPath

  const item = libraryItems.get(appName)
  const executable = findGameExecutable(
    newPath,
    item?.title,
    installed.platform
  )
  if (executable) {
    installed.executable = executable
  } else if (installed.executable) {
    // Detection can fail for an unusual layout; keep the same relative
    // launcher instead of leaving the executable pointing at the old folder.
    const relativeExecutable = relative(
      previousInstallPath,
      installed.executable
    )
    if (
      relativeExecutable &&
      !relativeExecutable.startsWith('..') &&
      !isAbsolute(relativeExecutable)
    ) {
      installed.executable = join(newPath, relativeExecutable)
    }
  }

  persistInstalled(installed)
  updateLibraryEntry(appName)
}

export function listUpdateableGames(): string[] {
  const updates: string[] = []
  for (const [appName, installed] of installedGames.entries()) {
    const item = libraryItems.get(appName)
    if (!item) {
      continue
    }
    const preferred = pickVariant(item, installed.platform)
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
  const item = libraryItems.get(appName)
  if (!item) {
    return undefined
  }

  const platform = toHumblePlatform(installPlatform)
  const preferred = pickVariant(item, platform)
  if (!preferred) {
    return undefined
  }

  const downloadSize = preferred.struct.fileSize || 0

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
      title: item.title
    }
  }
}

export function getDownloadForApp(
  appName: string,
  platform: HumbleInstallPlatform
) {
  const item = libraryItems.get(appName)
  if (!item) {
    return undefined
  }
  const preferred = pickVariant(item, platform)
  if (!preferred) {
    return undefined
  }
  return { item, ...preferred }
}

export function toHumblePlatform(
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

export function logMissingItem(appName: string) {
  logError(['Could not find Humble item', appName], LogPrefix.HumbleBundle)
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
  const pending = Array.from(libraryItems.values()).filter(
    (item) =>
      !gridImageCache.get(item.contentId) &&
      !artworkAttempts.has(item.contentId)
  )

  if (!pending.length) {
    return
  }

  const concurrency = 4
  for (let index = 0; index < pending.length; index += concurrency) {
    const batch = pending.slice(index, index + concurrency)
    await Promise.all(
      batch.map(async (item) => {
        artworkAttempts.add(item.contentId)
        const image = await searchImage(item.title)
        if (image) {
          gridImageCache.set(item.contentId, image)
        }
      })
    )
  }

  rebuildLibrary()
  sendFrontendMessage('refreshLibrary')
}
