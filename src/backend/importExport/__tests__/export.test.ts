import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import AdmZip from 'adm-zip'

jest.mock('electron-store')
jest.mock('backend/logger', () => ({
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  logError: jest.fn(),
  logDebug: jest.fn(),
  LogPrefix: { ImportExport: 'ImportExport' }
}))
jest.mock('backend/config', () => ({
  GlobalConfig: {
    get: () => ({
      getSettings: () => ({ customThemesPath: '' })
    })
  }
}))

const tmpRoot = mkdtempSync(join(tmpdir(), 'heroic-export-test-'))
const appFolder = join(tmpRoot, 'heroic')
const userData = join(tmpRoot, 'userData')

jest.mock('backend/constants/paths', () => ({
  appFolder,
  legacyUserDataPath: userData,
  heroicDataPath: userData,
  heroicStatePath: userData,
  heroicCachePath: userData,
  configPath: join(appFolder, 'config.json'),
  gamesConfigPath: join(appFolder, 'GamesConfig'),
  fixesPath: join(appFolder, 'fixes'),
  toolsPath: join(appFolder, 'tools')
}))

jest.mock('backend/constants/environment', () => ({
  isSnap: false
}))

jest.mock('electron', () => ({
  app: {
    getPath: () => userData,
    getVersion: () => '9.9.9-test'
  }
}))

const mockConfigStore = {
  get: jest.fn(),
  set: jest.fn(),
  delete: jest.fn()
}
const mockTimestamps = {
  game1: {
    firstPlayed: '2026-01-01T00:00:00.000Z',
    lastPlayed: '2026-04-01T00:00:00.000Z',
    totalPlayed: 123
  },
  namespace: {
    game2: { totalPlayed: 15 },
    game3: { firstPlayed: '2026-01-01' }
  }
}
jest.mock('backend/constants/key_value_stores', () => ({
  configStore: mockConfigStore,
  tsStore: { raw_store: mockTimestamps }
}))

jest.mock('backend/storeManagers', () => {
  const { BACKUP_PATHS: dest } =
    jest.requireActual<typeof import('../constants')>('../constants')
  const { readFileSync } = jest.requireActual<typeof import('fs')>('fs')
  const file = (source: string, destInZip: string) => ({
    source: () => source,
    destInZip
  })
  const readJson = (path: string): unknown => {
    try {
      return JSON.parse(readFileSync(path, 'utf-8'))
    } catch {
      return null
    }
  }
  const legendaryDir = join(appFolder, 'legendaryConfig', 'legendary')
  const nileDir = join(appFolder, 'nile_config', 'nile')
  const cacheDir = join(userData, 'store_cache')
  return {
    libraryManagerMap: {
      legendary: {
        getBackupPaths: () => ({
          credentials: [
            file(
              join(legendaryDir, 'user.json'),
              dest.credentials.legendaryUser
            )
          ],
          libraryCache: [
            file(
              join(cacheDir, 'legendary_library.json'),
              dest.libraryCache.legendaryLibrary
            ),
            file(
              join(legendaryDir, 'third-party-installed.json'),
              dest.libraryCache.legendaryThirdParty
            ),
            {
              ...file(
                join(legendaryDir, 'metadata'),
                dest.libraryCache.legendaryMetadataDir
              ),
              kind: 'dir'
            }
          ],
          installedGames: {
            ...file(
              join(legendaryDir, 'installed.json'),
              dest.libraryCache.legendaryInstalled
            ),
            countGames: () => {
              const data = readJson(join(legendaryDir, 'installed.json'))
              return data ? Object.keys(data as object).length : 0
            }
          }
        })
      },
      gog: {
        getBackupPaths: () => ({
          credentials: [
            file(
              join(userData, 'gog_store', 'config.json'),
              dest.credentials.gogConfig
            ),
            file(
              join(userData, 'gog_store', 'auth.json'),
              dest.credentials.gogAuth
            )
          ],
          libraryCache: [
            file(
              join(cacheDir, 'gog_library.json'),
              dest.libraryCache.gogLibrary
            )
          ],
          installedGames: {
            ...file(
              join(userData, 'gog_store', 'installed.json'),
              dest.libraryCache.gogInstalled
            ),
            countGames: () => {
              const data = readJson(
                join(userData, 'gog_store', 'installed.json')
              ) as { installed?: unknown[] } | null
              return Array.isArray(data?.installed) ? data.installed.length : 0
            }
          }
        })
      },
      nile: {
        getBackupPaths: () => ({
          credentials: [
            file(join(nileDir, 'current_user.json'), dest.credentials.nileUser)
          ],
          libraryCache: [
            file(
              join(cacheDir, 'nile_library.json'),
              dest.libraryCache.nileLibrary
            ),
            file(
              join(nileDir, 'library.json'),
              dest.libraryCache.nileLibraryFile
            )
          ],
          installedGames: {
            ...file(
              join(nileDir, 'installed.json'),
              dest.libraryCache.nileInstalled
            ),
            countGames: () => {
              const data = readJson(join(nileDir, 'installed.json'))
              return Array.isArray(data) ? data.length : 0
            }
          }
        })
      },
      zoom: {
        getBackupPaths: () => ({
          credentials: [
            file(
              join(userData, 'zoom_store', 'config.json'),
              dest.credentials.zoomConfig
            ),
            {
              ...file(
                join(userData, 'zoom_store', '.zoom.token'),
                dest.credentials.zoomToken
              ),
              indicatesLogin: false
            }
          ],
          libraryCache: [
            file(
              join(cacheDir, 'zoom_library.json'),
              dest.libraryCache.zoomLibrary
            )
          ]
        })
      },
      itchio: {
        getBackupPaths: () => {
          const libraryPath = join(cacheDir, 'itchio_library.json')
          return {
            credentials: [
              file(
                join(userData, 'itchio_store', 'config.json'),
                dest.credentials.itchioConfig
              ),
              {
                ...file(
                  join(appFolder, 'itchio_config', 'butler.db'),
                  dest.credentials.itchioButlerDb
                ),
                indicatesLogin: false
              }
            ],
            libraryCache: [file(libraryPath, dest.libraryCache.itchioLibrary)],
            installedGames: {
              ...file(libraryPath, dest.libraryCache.itchioLibrary),
              countGames: () => {
                const data = readJson(libraryPath) as {
                  library?: Array<{ is_installed?: boolean }>
                } | null
                return data?.library?.filter((g) => g.is_installed).length ?? 0
              }
            }
          }
        }
      },
      sideload: {
        getBackupPaths: () => ({
          credentials: [],
          libraryCache: [],
          sideloadLibrary: {
            ...file(
              join(userData, 'sideload_apps', 'library.json'),
              dest.sideloadLibrary.library
            ),
            countGames: () => {
              const data = readJson(
                join(userData, 'sideload_apps', 'library.json')
              ) as { games?: unknown[] } | null
              return Array.isArray(data?.games) ? data.games.length : 0
            }
          }
        })
      }
    }
  }
})

// Import after mocks so paths.ts picks them up
import { exportHeroicBackup } from '../export'
import { BACKUP_PATHS } from '../constants'

const writeJson = (path: string, data: unknown) => {
  writeFileSync(path, JSON.stringify(data, null, 2), 'utf-8')
}

describe('exportHeroicBackup', () => {
  beforeAll(() => {
    // Heroic global config
    mkdirSync(appFolder, { recursive: true })
    writeJson(join(appFolder, 'config.json'), {
      version: 'v0',
      defaultSettings: { winePrefix: '/prefix' }
    })

    // Per-game settings
    mkdirSync(join(appFolder, 'GamesConfig'), { recursive: true })
    writeJson(join(appFolder, 'GamesConfig', 'game1.json'), {
      game1: { winePrefix: '/custom' },
      version: 'v0.1',
      explicit: ['winePrefix']
    })
    writeJson(join(appFolder, 'GamesConfig', 'game2.json'), {
      game2: {},
      version: 'v0.1'
    })

    // Fixes
    mkdirSync(join(appFolder, 'fixes'), { recursive: true })
    writeJson(join(appFolder, 'fixes', 'game1-epic.json'), { fix: 'data' })

    // Legendary
    const legendaryDir = join(appFolder, 'legendaryConfig', 'legendary')
    mkdirSync(legendaryDir, { recursive: true })
    writeJson(join(legendaryDir, 'user.json'), { account_id: 'abc' })
    writeJson(join(legendaryDir, 'installed.json'), {
      game1: { app_name: 'game1', install_path: '/games/1' }
    })
    mkdirSync(join(legendaryDir, 'metadata'), { recursive: true })
    writeJson(join(legendaryDir, 'metadata', 'game1.json'), { title: 'Game 1' })

    // Nile
    const nileDir = join(appFolder, 'nile_config', 'nile')
    mkdirSync(nileDir, { recursive: true })
    writeJson(join(nileDir, 'current_user.json'), { tokens: {} })
    writeJson(join(nileDir, 'installed.json'), [
      { id: 'nile1', version: '1', path: '/n/1', size: 0 }
    ])

    // GOG store
    mkdirSync(join(userData, 'gog_store'), { recursive: true })
    writeJson(join(userData, 'gog_store', 'config.json'), {
      credentials: { access_token: 'x' },
      isLoggedIn: true
    })
    writeJson(join(userData, 'gog_store', 'installed.json'), {
      installed: [{ appName: 'gog1' }, { appName: 'gog2' }]
    })

    // itch.io
    mkdirSync(join(userData, 'itchio_store'), { recursive: true })
    writeJson(join(userData, 'itchio_store', 'config.json'), {
      profileId: 1,
      userData: { username: 'itch-user' }
    })
    mkdirSync(join(appFolder, 'itchio_config'), { recursive: true })
    writeFileSync(join(appFolder, 'itchio_config', 'butler.db'), 'db')

    // Sideload library
    mkdirSync(join(userData, 'sideload_apps'), { recursive: true })
    writeJson(join(userData, 'sideload_apps', 'library.json'), {
      games: [{ app_name: 'side1' }]
    })

    // Library caches
    mkdirSync(join(userData, 'store_cache'), { recursive: true })
    writeJson(join(userData, 'store_cache', 'legendary_library.json'), {
      library: [{ app_name: 'game1', title: 'Game 1' }]
    })
    writeJson(join(userData, 'store_cache', 'gog_library.json'), {
      games: [{ app_name: 'gog1', title: 'GOG 1' }]
    })
    writeJson(join(userData, 'store_cache', 'itchio_library.json'), {
      library: [
        { app_name: 'itchio-1', title: 'Itch 1', is_installed: true },
        { app_name: 'itchio-2', title: 'Itch 2', is_installed: false }
      ]
    })

    // Wine downloader store
    mkdirSync(join(userData, 'store'), { recursive: true })
    writeJson(join(userData, 'store', 'wine-downloader-info.json'), {
      'wine-releases': [
        { version: 'Wine-GE-1', isInstalled: true },
        { version: 'Wine-GE-2', isInstalled: false }
      ]
    })
  })

  afterAll(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  it('writes a zip with verbatim file copies and a manifest', async () => {
    const outputPath = join(tmpRoot, 'backup.zip')
    const result = await exportHeroicBackup({
      outputPath,
      stages: [
        'globalSettings',
        'perGameSettings',
        'credentials',
        'libraryCache',
        'sideloadLibrary',
        'wineMetadata',
        'playtime'
      ]
    })

    expect(result.success).toBe(true)
    expect(result.path).toBe(outputPath)

    const zip = new AdmZip(outputPath)

    // Global config verbatim
    const onDiskConfig = readFileSync(join(appFolder, 'config.json'))
    const inZipConfig = zip.getEntry(BACKUP_PATHS.globalSettings.config)
    expect(inZipConfig).toBeTruthy()
    expect(inZipConfig!.getData().equals(onDiskConfig)).toBe(true)

    // Per-game verbatim (not mapped through Object.entries)
    const onDiskGame1 = readFileSync(
      join(appFolder, 'GamesConfig', 'game1.json')
    )
    const inZipGame1 = zip.getEntry(
      `${BACKUP_PATHS.perGameSettings.dir}game1.json`
    )
    expect(inZipGame1).toBeTruthy()
    expect(inZipGame1!.getData().equals(onDiskGame1)).toBe(true)

    // Credentials
    expect(zip.getEntry(BACKUP_PATHS.credentials.legendaryUser)).toBeTruthy()
    expect(zip.getEntry(BACKUP_PATHS.credentials.nileUser)).toBeTruthy()
    expect(zip.getEntry(BACKUP_PATHS.credentials.gogConfig)).toBeTruthy()
    expect(zip.getEntry(BACKUP_PATHS.credentials.itchioConfig)).toBeTruthy()
    expect(zip.getEntry(BACKUP_PATHS.credentials.itchioButlerDb)).toBeTruthy()

    // Library cache
    expect(
      zip.getEntry(BACKUP_PATHS.libraryCache.legendaryLibrary)
    ).toBeTruthy()
    expect(
      zip.getEntry(BACKUP_PATHS.libraryCache.legendaryInstalled)
    ).toBeTruthy()
    expect(zip.getEntry(BACKUP_PATHS.libraryCache.gogInstalled)).toBeTruthy()
    expect(zip.getEntry(BACKUP_PATHS.libraryCache.itchioLibrary)).toBeTruthy()
    // itch.io's library and installed games share one file, so the archive
    // must contain it exactly once even though both entries point at it.
    expect(
      zip
        .getEntries()
        .filter((e) => e.entryName === BACKUP_PATHS.libraryCache.itchioLibrary)
    ).toHaveLength(1)

    // Sideload
    expect(zip.getEntry(BACKUP_PATHS.sideloadLibrary.library)).toBeTruthy()

    // Wine
    expect(zip.getEntry(BACKUP_PATHS.wineMetadata.store)).toBeTruthy()

    expect(
      JSON.parse(zip.getEntry(BACKUP_PATHS.playtime.file)!.getData().toString())
    ).toEqual(mockTimestamps)
    expect(result.manifest?.counts.playtimeGames).toBe(3)

    // Manifest
    const manifestEntry = zip.getEntry(BACKUP_PATHS.manifest)
    expect(manifestEntry).toBeTruthy()
    const manifest = JSON.parse(manifestEntry!.getData().toString('utf-8')) as {
      formatVersion: number
      heroicVersion: string
      counts: {
        perGameSettings: number
        installedGames: Record<string, number>
        credentials: Record<string, boolean>
        fixesIncluded: boolean
        wineVersions: number
        sideloadGames: number
      }
    }
    expect(manifest.formatVersion).toBe(1)
    expect(manifest.heroicVersion).toBe('9.9.9-test')
    expect(manifest.counts.perGameSettings).toBe(2)
    expect(manifest.counts.installedGames.legendary).toBe(1)
    expect(manifest.counts.installedGames.gog).toBe(2)
    expect(manifest.counts.installedGames.nile).toBe(1)
    expect(manifest.counts.installedGames.itchio).toBe(1)
    expect(manifest.counts.sideloadGames).toBe(1)
    expect(manifest.counts.credentials).toEqual({
      legendary: true,
      nile: true,
      gog: true,
      zoom: false,
      itchio: true
    })
    expect(manifest.counts.fixesIncluded).toBe(true)
    expect(manifest.counts.wineVersions).toBe(1)
  })

  it('skips stages that are not selected', async () => {
    const outputPath = join(tmpRoot, 'partial.zip')
    const result = await exportHeroicBackup({
      outputPath,
      stages: ['globalSettings']
    })

    expect(result.success).toBe(true)
    const zip = new AdmZip(outputPath)
    expect(zip.getEntry(BACKUP_PATHS.globalSettings.config)).toBeTruthy()
    expect(zip.getEntry(BACKUP_PATHS.credentials.legendaryUser)).toBeFalsy()
    expect(zip.getEntry(BACKUP_PATHS.libraryCache.legendaryLibrary)).toBeFalsy()
    expect(zip.getEntry(BACKUP_PATHS.categories.file)).toBeFalsy()
    expect(zip.getEntry(BACKUP_PATHS.playtime.file)).toBeFalsy()
  })

  it('exports custom categories with a count in the manifest', async () => {
    mockConfigStore.get.mockReturnValue({
      Favorites: ['game1', 'side1'],
      RPGs: ['gog1']
    })

    const outputPath = join(tmpRoot, 'categories.zip')
    const result = await exportHeroicBackup({
      outputPath,
      stages: ['categories']
    })

    expect(result.success).toBe(true)
    expect(result.manifest?.counts.categories).toBe(2)

    const zip = new AdmZip(outputPath)
    const entry = zip.getEntry(BACKUP_PATHS.categories.file)
    expect(entry).toBeTruthy()
    expect(JSON.parse(entry!.getData().toString('utf-8'))).toEqual({
      Favorites: ['game1', 'side1'],
      RPGs: ['gog1']
    })
  })
})
