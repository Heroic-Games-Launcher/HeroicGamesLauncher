import {
  ExecResult,
  GameInfo,
  InstallInfo,
  InstallPlatform,
  LaunchOption
} from 'common/types'
import {
  ItchioGame,
  ItchioGameInteraction,
  ItchioGameInteractionResult,
  ItchioGameSource,
  ItchioGameStatus,
  ItchioInstallInfo,
  ItchioUpload
} from 'common/types/itchio'
import { ItchioGameInfo } from './types'
import {
  Game,
  LibraryManager,
  RunnerBackupPaths
} from 'common/types/game_manager'

import { join, relative } from 'path'
import { readFileSync } from 'graceful-fs'

import {
  LogPrefix,
  logDebug,
  logError,
  logInfo,
  logWarning
} from 'backend/logger'
import { BACKUP_PATHS } from 'backend/importExport/constants'
import { sendFrontendMessage } from 'backend/ipc'

import { getClient } from './butlerd'
import { configStore, installStore, libraryStore } from './electronStores'
import { butlerDbPath, itchioStoreConfigPath } from './constants'
import { ItchioUser } from './user'
import ItchioGameManager from './games'
import setupItchio from './setup'
import type { ButlerdClient } from './butlerdClient'

interface DownloadKeyRecord {
  id: number
  gameId: number
  game: ItchioGame
}

interface FetchGameUploadsResult {
  uploads: ItchioUpload[]
}

interface PagedResult<T> {
  items?: T[]
  stale?: boolean
  nextCursor?: string
}

interface ButlerdBundleKey {
  bundleId: number
  bundle?: { id: number; title: string }
}

interface ButlerdBundleGame {
  bundleId: number
  game?: ItchioGame
}

interface ButlerdCollection {
  id: number
  title: string
}

interface ButlerdCollectionGame {
  collectionId: number
  game?: ItchioGame
}

interface FetchGameOwnershipResult {
  owned: boolean
  bundleId?: number
}

interface InstallGetUploadsResult {
  uploads?: ItchioUpload[]
  incompatibleUploads?: ItchioUpload[]
}

// Lutris-compatible escape hatch for games the owned-keys list misses.
const DISCOVERY_COLLECTION_NAMES = ['heroic', 'lutris']
const CATALOG_COLLECTION_NAME = 'heroic'

const MAX_PAGES = 50
const PLAYTIME_CACHE_TTL_MS = 5 * 60 * 1000

const inMemoryLibrary: Map<string, ItchioGameInfo> = new Map()
const playtimeCache = new Map<string, { minutes: number; at: number }>()

function gameToAppName(game: ItchioGame): string {
  return `itchio-${game.id}`
}

export function gameIdFromAppName(appName: string): number | undefined {
  const id = Number(appName.replace(/^itchio-/, ''))
  return Number.isNaN(id) ? undefined : id
}

function discoveryStatus(
  game: ItchioGame,
  source: ItchioGameSource
): ItchioGameStatus {
  if (source !== 'collection') return 'owned'
  const isFree = !game.canBeBought || (game.minPrice ?? 0) === 0
  return isFree ? 'free' : 'unowned'
}

function gameToGameInfo(game: ItchioGame): ItchioGameInfo {
  const cover = game.coverUrl ?? game.stillCoverUrl ?? ''
  const platforms = game.platforms ?? {}
  // Follow the store metadata like GOG/Zoom: expose Linux when the game has
  // a Linux upload. The install modal always offers Windows through Wine,
  // with Linux as the default when available.
  const is_mac_native = Boolean(platforms.osx)
  const is_linux_native = Boolean(platforms.linux)
  const availablePlatforms: InstallPlatform[] = []
  if (is_linux_native) availablePlatforms.push('linux')
  if (is_mac_native) availablePlatforms.push('Mac')
  if (platforms.windows) availablePlatforms.push('Windows')
  return {
    app_name: gameToAppName(game),
    runner: 'itchio',
    title: game.title,
    art_cover: cover,
    art_square: cover,
    install: {},
    is_installed: false,
    canRunOffline: true,
    store_url: game.url,
    developer: game.user?.displayName || game.user?.username,
    description: game.shortText,
    is_mac_native,
    is_linux_native,
    availablePlatforms,
    itchio_classification: game.classification
  }
}

function loadFromCache(): GameInfo[] {
  const cached = libraryStore.get('library', [])
  for (const g of cached) inMemoryLibrary.set(g.app_name, g)
  return cached
}

async function initItchioLibraryManager(): Promise<void> {
  await setupItchio()
  loadFromCache()
  if (!ItchioUser.isLoggedIn()) {
    logDebug(
      'itch.io: not logged in, skipping initial refresh',
      LogPrefix.Itchio
    )
    return
  }
  try {
    await refresh()
  } catch (err) {
    logError(
      ['itch.io initial library refresh failed:', (err as Error).message],
      LogPrefix.Itchio
    )
  }
}

async function fetchAllPages<T>(
  client: ButlerdClient,
  method: string,
  params: Record<string, unknown>,
  forceFresh: boolean
): Promise<T[]> {
  const items: T[] = []
  let cursor: string | undefined
  let pages = 0
  let fresh = forceFresh

  do {
    let result = await client.call<PagedResult<T>>(method, {
      ...params,
      cursor,
      fresh
    })
    if (pages === 0 && !fresh && result.stale) {
      result = await client.call<PagedResult<T>>(method, {
        ...params,
        cursor,
        fresh: true
      })
    }
    items.push(...(result.items ?? []))
    cursor = result.nextCursor
    fresh = false
    pages += 1
    if (pages > MAX_PAGES) {
      logError(
        `${method} bailed out after ${MAX_PAGES} pages`,
        LogPrefix.Itchio
      )
      break
    }
  } while (cursor)

  return items
}

async function fetchOwnedKeyGames(
  client: ButlerdClient,
  profileId: number
): Promise<ItchioGame[]> {
  // Not Fetch.ProfileGames: that one lists games the user develops.
  const keys = await fetchAllPages<DownloadKeyRecord>(
    client,
    'Fetch.ProfileOwnedKeys',
    { profileId },
    true
  )
  return keys.flatMap((key) => (key.game ? [key.game] : []))
}

// Bundle games only get a download key when claimed, so they need their own source.
async function fetchBundleGames(
  client: ButlerdClient,
  profileId: number
): Promise<ItchioGame[]> {
  // Best effort: older butler builds don't expose bundle ownership.
  await client
    .call('Fetch.ProfileBundleOwnerships', { profileId, fresh: true })
    .catch((err: Error) => {
      logDebug(
        ['itch.io bundle ownership sync skipped:', err.message],
        LogPrefix.Itchio
      )
    })

  const bundleKeys = await fetchAllPages<ButlerdBundleKey>(
    client,
    'Fetch.ProfileOwnedBundles',
    { profileId },
    true
  )

  const games: ItchioGame[] = []
  const seenBundles = new Set<number>()
  for (const bundleKey of bundleKeys) {
    if (seenBundles.has(bundleKey.bundleId)) continue
    seenBundles.add(bundleKey.bundleId)
    const bundleGames = await fetchAllPages<ButlerdBundleGame>(
      client,
      'Fetch.BundleGames',
      { profileId, bundleId: bundleKey.bundleId },
      false
    )
    for (const item of bundleGames) {
      if (item.game) games.push(item.game)
    }
  }
  return games
}

// Lutris-style discovery from a collection the user named "heroic"/"lutris".
async function fetchCollectionGames(
  client: ButlerdClient,
  profileId: number
): Promise<ItchioGame[]> {
  const collections = await fetchAllPages<ButlerdCollection>(
    client,
    'Fetch.ProfileCollections',
    { profileId },
    true
  )
  const discovery = collections.filter((collection) =>
    DISCOVERY_COLLECTION_NAMES.includes(
      (collection.title ?? '').trim().toLowerCase()
    )
  )

  const games: ItchioGame[] = []
  for (const collection of discovery) {
    const collectionGames = await fetchAllPages<ButlerdCollectionGame>(
      client,
      'Fetch.Collection.Games',
      { profileId, collectionId: collection.id },
      false
    )
    for (const item of collectionGames) {
      if (item.game) games.push(item.game)
    }
  }
  return games
}

function findCatalogCollection(
  collections: ButlerdCollection[]
): ButlerdCollection | undefined {
  for (const name of DISCOVERY_COLLECTION_NAMES) {
    const found = collections.find(
      (collection) => (collection.title ?? '').trim().toLowerCase() === name
    )
    if (found) return found
  }
  return undefined
}

// Adds a game to the itch.io collection the library syncs, creating it if needed.
export async function addGameToCatalog(appName: string): Promise<ExecResult> {
  const gameId = gameIdFromAppName(appName)
  const profileId = configStore.get_nodefault('profileId')

  if (gameId === undefined) {
    return { stdout: '', stderr: '', error: `Unknown itch.io app ${appName}` }
  }
  if (profileId === undefined) {
    return { stdout: '', stderr: '', error: 'Not logged in to itch.io' }
  }

  try {
    const client = await getClient()
    const collections = await fetchAllPages<ButlerdCollection>(
      client,
      'Fetch.ProfileCollections',
      { profileId },
      true
    )
    const catalog = findCatalogCollection(collections)

    if (catalog) {
      await client.call('Collections.AddGame', {
        profileId,
        collectionId: catalog.id,
        gameId
      })
    } else {
      await client.call('Collections.Create', {
        profileId,
        title: CATALOG_COLLECTION_NAME,
        private: true,
        gameId
      })
    }

    return { stdout: 'done', stderr: '' }
  } catch (err) {
    logError(
      ['itch.io add to catalog failed:', (err as Error).message],
      LogPrefix.Itchio
    )
    return { stdout: '', stderr: '', error: (err as Error).message }
  }
}

async function refresh(): Promise<ExecResult | null> {
  const profileId = configStore.get_nodefault('profileId')
  if (profileId === undefined) {
    logInfo(
      'itch.io refresh skipped: no profile id (not logged in)',
      LogPrefix.Itchio
    )
    return null
  }

  const client = await getClient()
  const ownedGames = await fetchOwnedKeyGames(client, profileId)

  // Best effort: a failing source must not empty the library.
  const [bundleGames, collectionGames] = await Promise.all([
    fetchBundleGames(client, profileId).catch((err: Error) => {
      logWarning(
        ['itch.io bundle games fetch failed:', err.message],
        LogPrefix.Itchio
      )
      return []
    }),
    fetchCollectionGames(client, profileId).catch((err: Error) => {
      logWarning(
        ['itch.io collection games fetch failed:', err.message],
        LogPrefix.Itchio
      )
      return []
    })
  ])
  const games: Array<{ game: ItchioGame; source: ItchioGameSource }> = [
    ...ownedGames.map((game) => ({ game, source: 'owned' as const })),
    ...bundleGames.map((game) => ({ game, source: 'bundle' as const })),
    ...collectionGames.map((game) => ({ game, source: 'collection' as const }))
  ]

  // A game owned through several download keys (e.g. bought directly AND
  // via a bundle) comes back once per key — dedupe by app_name so the
  // library doesn't render duplicate entries.
  const merged = new Map<string, ItchioGameInfo>()
  for (const { game, source } of games) {
    const info = gameToGameInfo(game)
    if (merged.has(info.app_name)) continue
    info.itchio_source = source
    info.itchio_status = discoveryStatus(game, source)
    info.installable = info.itchio_status !== 'unowned'
    const existing = inMemoryLibrary.get(info.app_name)
    if (existing?.is_installed) {
      info.install = existing.install
      info.is_installed = true
      info.folder_name = existing.folder_name
      info.caveId = existing.caveId
    }
    merged.set(info.app_name, info)
  }
  // Installed games can be missing from the response (revoked key,
  // delisted game, truncated pagination) — never drop them, or the
  // install would vanish from the library and orphan its files.
  for (const existing of inMemoryLibrary.values()) {
    if (existing.is_installed && !merged.has(existing.app_name)) {
      merged.set(existing.app_name, existing)
    }
  }
  inMemoryLibrary.clear()
  for (const [appName, info] of merged) inMemoryLibrary.set(appName, info)
  libraryStore.set('library', Array.from(merged.values()))
  logInfo(
    `itch.io library refreshed: ${merged.size} games ` +
      `(${ownedGames.length} owned keys, ${bundleGames.length} bundle games, ` +
      `${collectionGames.length} collection games)`,
    LogPrefix.Itchio
  )
  return { stdout: '', stderr: '' }
}

export function getGameInfo(appName: string): ItchioGameInfo | undefined {
  return inMemoryLibrary.get(appName)
}

async function getItchioPlaytime(appName: string): Promise<number | undefined> {
  const profileId = configStore.get_nodefault('profileId')
  if (profileId === undefined) return undefined

  const gameId = gameIdFromAppName(appName)
  if (gameId === undefined) return undefined

  const cached = playtimeCache.get(appName)
  if (cached && Date.now() - cached.at < PLAYTIME_CACHE_TTL_MS) {
    return cached.minutes
  }

  try {
    const client = await getClient()
    const result = await client.call<ItchioGameInteractionResult>(
      'Fetch.GameInteraction',
      { profileId, gameId, fresh: true }
    )
    const interaction: ItchioGameInteraction | undefined = result.interaction
    const secondsRun = interaction?.secondsRun ?? 0
    if (result.stale || secondsRun < 60) return undefined
    const minutes = Math.floor(secondsRun / 60)
    playtimeCache.set(appName, { minutes, at: Date.now() })
    return minutes
  } catch (err) {
    logWarning(
      ['itch.io playtime lookup failed:', (err as Error).message],
      LogPrefix.Itchio
    )
    return undefined
  }
}

// Heroic's frontend runs values through `handleRunnersPlatforms` before they
// reach non-legendary backends, so we may receive either Heroic's display
// values ('Mac', 'Windows') or the runner-normalised ones ('osx', 'windows').
export function butlerdPlatformKey(
  platform: InstallPlatform
): 'windows' | 'linux' | 'osx' | undefined {
  switch (platform) {
    case 'Mac':
    case 'osx':
      return 'osx'
    case 'linux':
      return 'linux'
    case 'Windows':
    case 'windows':
      return 'windows'
    default:
      return undefined
  }
}

function pickUploadForPlatform(
  uploads: ItchioUpload[],
  platform: InstallPlatform,
  strict: boolean
): ItchioUpload | undefined {
  if (uploads.length === 0) return undefined
  const key = butlerdPlatformKey(platform)
  if (key) {
    const matching = uploads.filter((u) => Boolean(u.platforms?.[key]))
    if (matching.length > 0) {
      return matching.slice().sort((a, b) => b.size - a.size)[0]
    }
  }
  if (strict) return undefined
  return uploads.slice().sort((a, b) => b.size - a.size)[0]
}

function markGameAsOwned(gameId: number): void {
  const appName = `itchio-${gameId}`
  const info = inMemoryLibrary.get(appName)
  if (!info) return
  info.itchio_source = 'owned'
  info.itchio_status = 'owned'
  info.installable = true
  libraryStore.set('library', Array.from(inMemoryLibrary.values()))
  sendFrontendMessage('pushGameToLibrary', info)
}

// Paid uploads stay hidden until the bundle's key is claimed; this claims it.
async function fetchBundleOwnedUpload(
  client: ButlerdClient,
  gameId: number,
  profileId: number | undefined,
  installPlatform: InstallPlatform,
  strict: boolean
): Promise<ItchioUpload | undefined> {
  if (profileId === undefined) return undefined

  const ownership = await client
    .call<FetchGameOwnershipResult>('Fetch.GameOwnership', {
      profileId,
      gameId
    })
    .catch((err: Error) => {
      logDebug(
        ['itch.io ownership lookup skipped:', err.message],
        LogPrefix.Itchio
      )
      return undefined
    })
  if (!ownership?.owned || !ownership.bundleId) return undefined

  const result = await client.call<InstallGetUploadsResult>(
    'Install.GetUploads',
    { gameId, profileId }
  )
  markGameAsOwned(gameId)
  const uploads = [
    ...(result.uploads ?? []),
    ...(result.incompatibleUploads ?? [])
  ]
  return pickUploadForPlatform(uploads, installPlatform, strict)
}

async function fetchInstallInfo(
  appName: string,
  installPlatform: InstallPlatform,
  strict: boolean
): Promise<ItchioInstallInfo | undefined> {
  const info = inMemoryLibrary.get(appName)
  if (!info) {
    logError(`itch.io getInstallInfo: unknown app ${appName}`, LogPrefix.Itchio)
    return undefined
  }
  const gameId = gameIdFromAppName(appName)
  if (gameId === undefined) return undefined

  try {
    const client = await getClient()
    const profileId = configStore.get_nodefault('profileId')
    // `compatible: true` would drop windows uploads on macOS/linux —
    // exactly what Heroic offers via Wine — so always fetch the full list.
    const result = await client.call<FetchGameUploadsResult>(
      'Fetch.GameUploads',
      { gameId, profileId, fresh: true }
    )
    let upload = pickUploadForPlatform(
      result.uploads ?? [],
      installPlatform,
      strict
    )
    if (!upload) {
      upload = await fetchBundleOwnedUpload(
        client,
        gameId,
        profileId,
        installPlatform,
        strict
      )
    }
    if (!upload) {
      if (!strict) {
        logError(
          `itch.io: no uploads available for ${appName} on ${installPlatform}`,
          LogPrefix.Itchio
        )
      }
      return undefined
    }
    return {
      game: { ...info, id: gameId, owned_dlc: [] } as unknown as ItchioGame,
      upload,
      install_size: upload.size,
      download_size: upload.size,
      launch_options: [],
      manifest: { disk_size: upload.size, download_size: upload.size }
    }
  } catch (err) {
    logError(
      ['itch.io getInstallInfo failed:', (err as Error).message],
      LogPrefix.Itchio
    )
    return undefined
  }
}

// Lenient: falls back to the largest upload so the GamePage preflight
// call can render size/metadata even when no upload matches the host
// platform. Must satisfy the LibraryManager contract — third arg is
// fixed by Heroic, not customisable here.
async function getInstallInfo(
  appName: string,
  installPlatform: InstallPlatform
): Promise<InstallInfo | undefined> {
  const installInfo = await fetchInstallInfo(appName, installPlatform, false)
  if (installInfo) installStore.set(appName, installInfo)
  return installInfo as unknown as InstallInfo | undefined
}

// Strict: only returns an upload that advertises the requested platform.
// Used by `install()` so the user's platform choice is honoured exactly.
export function getStrictInstallInfo(
  appName: string,
  installPlatform: InstallPlatform
): Promise<ItchioInstallInfo | undefined> {
  return fetchInstallInfo(appName, installPlatform, true)
}

interface CheckUpdateGameUpdate {
  caveId: string
  game?: { id?: number }
}

interface CheckUpdateResult {
  updates: CheckUpdateGameUpdate[]
  warnings?: string[]
}

async function listUpdateableGames(): Promise<string[]> {
  if (!ItchioUser.isLoggedIn()) return []
  const appByCave = new Map<string, string>()
  for (const game of inMemoryLibrary.values()) {
    if (game.is_installed && game.caveId)
      appByCave.set(game.caveId, game.app_name)
  }
  if (appByCave.size === 0) return []

  try {
    const client = await getClient()
    const result = await client.call<CheckUpdateResult>('CheckUpdate', {
      caveIds: Array.from(appByCave.keys()),
      verbose: false
    })
    const updates: string[] = []
    for (const update of result.updates ?? []) {
      const appName = appByCave.get(update.caveId)
      if (appName) updates.push(appName)
    }
    return updates
  } catch (err) {
    logError(
      ['itch.io CheckUpdate failed:', (err as Error).message],
      LogPrefix.Itchio
    )
    return []
  }
}

export function changeGameInstallPath(
  appName: string,
  newPath: string
): Promise<void> {
  const info = inMemoryLibrary.get(appName)
  if (info?.install) {
    const oldPath = info.install.install_path
    // Keep the recorded executable pointing inside the new folder.
    if (oldPath && info.install.executable?.startsWith(oldPath)) {
      info.install.executable = join(
        newPath,
        relative(oldPath, info.install.executable)
      )
    }
    info.install.install_path = newPath
    info.folder_name = newPath
    libraryStore.set('library', Array.from(inMemoryLibrary.values()))
  }
  return Promise.resolve()
}

function changeVersionPinnedStatus(appName: string, status: boolean): void {
  logDebug(
    `itch.io changeVersionPinnedStatus(${appName}, ${status}) is a no-op`,
    LogPrefix.Itchio
  )
}

export function installState(appName: string, state: boolean): void {
  const info = inMemoryLibrary.get(appName)
  if (!info) return
  info.is_installed = state
  if (!state) {
    info.install = {}
    delete info.caveId
    delete info.folder_name
  }
  inMemoryLibrary.set(appName, info)
  libraryStore.set('library', Array.from(inMemoryLibrary.values()))
}

function getLaunchOptions(appName: string): LaunchOption[] {
  const cached = installStore.get(appName)
  return cached?.launch_options ?? []
}

// Library-level manager. The functions above hold the implementation; this
// class binds them to the class-based store-manager contract.
export default class ItchioLibraryManager implements LibraryManager {
  init(): Promise<void> {
    return initItchioLibraryManager()
  }

  getGame(id: string): Game {
    return new ItchioGameManager(id)
  }

  refresh(): Promise<ExecResult | null> {
    return refresh()
  }

  getGameInfo(appName: string): GameInfo | undefined {
    return getGameInfo(appName)
  }

  getInstallInfo(
    appName: string,
    installPlatform: InstallPlatform,
    // itch.io install info needs no branch/build/lang options
    /* eslint-disable-next-line @typescript-eslint/no-unused-vars */
    options?: {
      branch?: string
      build?: string
      lang?: string
      retries?: number
    }
  ): Promise<InstallInfo | undefined> {
    return getInstallInfo(appName, installPlatform)
  }

  listUpdateableGames(): Promise<string[]> {
    return listUpdateableGames()
  }

  changeGameInstallPath(appName: string, newPath: string): Promise<void> {
    return changeGameInstallPath(appName, newPath)
  }

  changeVersionPinnedStatus(appName: string, status: boolean): void {
    changeVersionPinnedStatus(appName, status)
  }

  installState(appName: string, state: boolean): void {
    installState(appName, state)
  }

  getLaunchOptions(appName: string): LaunchOption[] {
    return getLaunchOptions(appName)
  }

  getItchioPlaytime(appName: string): Promise<number | undefined> {
    return getItchioPlaytime(appName)
  }

  getBackupPaths(): RunnerBackupPaths {
    return {
      credentials: [
        {
          source: () => itchioStoreConfigPath,
          destInZip: BACKUP_PATHS.credentials.itchioConfig
        },
        {
          // butlerd keeps the authenticated profile (the API token lives in
          // its sqlite db), so restoring the config alone is not enough to
          // keep the user logged in.
          source: () => butlerDbPath,
          destInZip: BACKUP_PATHS.credentials.itchioButlerDb,
          indicatesLogin: false
        }
      ],
      libraryCache: [
        {
          source: () => libraryStore.path,
          destInZip: BACKUP_PATHS.libraryCache.itchioLibrary
        }
      ],
      installedGames: {
        // itch.io records installed state in the same library file, so reuse
        // the entry that is already in the archive and just report a count.
        source: () => libraryStore.path,
        destInZip: BACKUP_PATHS.libraryCache.itchioLibrary,
        countGames: () => {
          try {
            const data = JSON.parse(
              readFileSync(libraryStore.path, 'utf-8')
            ) as {
              library?: Array<{ is_installed?: boolean }>
            }
            return Array.isArray(data.library)
              ? data.library.filter((g) => g?.is_installed).length
              : 0
          } catch {
            return 0
          }
        }
      }
    }
  }
}
