import ZoomLibraryManager from '../library'
import { ZoomUser } from '../user'
import type { GameInfo } from 'common/types'
import type { ZoomFilesResponse, ZoomInstallInfo } from 'common/types/zoom'

jest.mock('../games', () => ({
  __esModule: true,
  default: class {}
}))
jest.mock('../user', () => ({
  ZoomUser: { makeRequest: jest.fn() }
}))
jest.mock('../constants', () => ({
  apiUrl: 'https://www.zoom-platform.com',
  tokenPath: '/tmp/zoom.token',
  zoomConfigPath: '/tmp/zoom-config.json'
}))
jest.mock('../electronStores', () => ({
  libraryStore: { get: jest.fn(), set: jest.fn() },
  installedGamesStore: { get: jest.fn(() => []) },
  installInfoStore: { get: jest.fn(), set: jest.fn(), has: jest.fn() },
  configStore: { get: jest.fn(), set: jest.fn() }
}))
jest.mock('backend/logger', () => ({
  getRunnerLogWriter: () => ({ logInfo: jest.fn() }),
  logDebug: jest.fn(),
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Zoom: 'Zoom' }
}))
jest.mock('backend/utils', () => ({
  getFileSize: (bytes: number) => `${bytes}`,
  parseSize: (size: string) => {
    const units = ['bytes', 'kb', 'mb', 'gb', 'tb', 'pb']
    let value = size.trim().toLowerCase()
    let unitIndex = 0
    for (const unit of units) {
      if (value.endsWith(unit)) {
        value = value.slice(0, -unit.length).trim()
        break
      }
      unitIndex += 1
    }
    return Math.round(parseFloat(value) * 1024 ** unitIndex)
  }
}))
jest.mock('backend/online_monitor', () => ({ isOnline: () => true }))
jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))

const { libraryStore, installInfoStore, configStore } = jest.requireMock<{
  libraryStore: { get: jest.Mock; set: jest.Mock }
  installInfoStore: { get: jest.Mock; set: jest.Mock; has: jest.Mock }
  configStore: { get: jest.Mock; set: jest.Mock }
}>('../electronStores')

const zoomUserMock = ZoomUser as unknown as { makeRequest: jest.Mock }

const appName = '4a9f29a6-eb14-44da-a3f8-6a8f2bfbd80e'

// Trimmed response from GET /li/game/4a9f29a6-eb14-44da-a3f8-6a8f2bfbd80e/files
// for Akalabeth: World of Doom on Zoom Platform.
const akalabethFilesResponse = {
  windows: [
    {
      id: '3e120cfa-85a7-4dc2-b487-e98b00cf3ecb',
      name: 'Akalabeth-World-of-Doom-English-Setup-1.0.exe',
      version: '1.0',
      lang: 'English',
      part: '0',
      size: '9.98 MB'
    }
  ],
  mac: [
    {
      id: 'ae222f51-92ab-4bf6-9126-aa5e88236f4d',
      name: 'Akalabeth-World-of-Doom-English-1.0.zip',
      version: '1.0',
      lang: 'English',
      part: '0',
      size: '10.65 MB'
    }
  ],
  linux: [
    {
      id: 'b359dde9-382c-4875-94ff-e05a24da9501',
      name: 'Akalabeth-World-of-Doom-English-1.0.tar.xz',
      version: '1.0',
      lang: 'English',
      part: '0',
      size: '4.86 MB'
    }
  ],
  misc: [
    {
      id: 'bbe252c5-eda3-463b-82ba-bb4777cfe7b8',
      name: 'Akalabeth-World-of-Doom-Wallpaper-1.0.jpg',
      version: '1.0',
      lang: 'English',
      part: '0',
      size: '1.90 MB'
    }
  ],
  manual: [
    {
      id: '68faefc6-a1fb-4d17-956d-273d8ec53fd0',
      name: 'Akalabeth-World-of-Doom-English-Manual-1.0.pdf',
      version: '1.0',
      lang: 'English',
      part: '0',
      size: '1.72 MB'
    }
  ],
  soundtrack: []
} as unknown as ZoomFilesResponse

const akalabethGame: GameInfo = {
  runner: 'zoom',
  app_name: appName,
  title: 'Akalabeth: World of Doom',
  description: 'Dive deep into dungeons.',
  art_cover: 'https://www.zoom-platform.com/storage/2609/Akalabeth.png',
  art_square: 'https://www.zoom-platform.com/storage/2609/Akalabeth.png',
  extra: {
    about: {
      description: 'Dive deep into dungeons.',
      shortDescription: ''
    },
    reqs: [],
    genres: []
  },
  folder_name: 'akalabeth-world-of-doom',
  install: { is_dlc: false },
  is_installed: false,
  canRunOffline: true,
  availablePlatforms: ['linux', 'Windows']
} as GameInfo

const cachedInfo = {
  game: {
    app_name: appName,
    title: 'Akalabeth: World of Doom',
    owned_dlc: [],
    version: 'N/A',
    launch_options: [],
    branches: [],
    buildId: 'N/A'
  },
  manifest: {
    disk_size: 10464788,
    download_size: 10464788,
    app_name: appName,
    languages: [],
    versionEtag: '',
    dependencies: [],
    perLangSize: {
      '*': { download_size: 10464788, disk_size: 10464788 }
    }
  }
} as ZoomInstallInfo

describe('ZoomLibraryManager.getInstallInfo', () => {
  let infoCache: Map<string, ZoomInstallInfo>
  let storedFileIds: unknown

  beforeEach(() => {
    infoCache = new Map()
    storedFileIds = {}

    libraryStore.get.mockReturnValue([akalabethGame])
    installInfoStore.has.mockImplementation((key: string) => infoCache.has(key))
    installInfoStore.get.mockImplementation((key: string) => infoCache.get(key))
    installInfoStore.set.mockImplementation(
      (key: string, value: ZoomInstallInfo) => {
        infoCache.set(key, value)
      }
    )
    configStore.get.mockImplementation((key: string, fallback: unknown) =>
      key === 'installedFileIds' ? storedFileIds : fallback
    )
    configStore.set.mockImplementation((key: string, value: unknown) => {
      if (key === 'installedFileIds') {
        storedFileIds = value
      }
    })
    zoomUserMock.makeRequest.mockResolvedValue(akalabethFilesResponse)
  })

  it('builds valid install info from the real Akalabeth files response', async () => {
    storedFileIds = {
      [appName]: {
        windows: ['3e120cfa-85a7-4dc2-b487-e98b00cf3ecb', 'removed-file-id']
      }
    }

    const info = await new ZoomLibraryManager().getInstallInfo(
      appName,
      'windows'
    )

    expect(zoomUserMock.makeRequest).toHaveBeenCalledWith(
      `https://www.zoom-platform.com/li/game/${appName}/files`
    )
    expect(info).toBeDefined()
    expect(info?.game).toMatchObject({
      app_name: appName,
      title: 'Akalabeth: World of Doom'
    })
    expect(info?.manifest).toMatchObject({
      app_name: appName,
      disk_size: 10464788,
      download_size: 10464788,
      perLangSize: {
        '*': { download_size: 10464788, disk_size: 10464788 }
      }
    })
    expect(info?.files?.game).toEqual([
      {
        url: undefined,
        filename: 'Akalabeth-World-of-Doom-English-Setup-1.0.exe',
        total_size: 10464788,
        id: '3e120cfa-85a7-4dc2-b487-e98b00cf3ecb',
        name: 'Akalabeth-World-of-Doom-English-Setup-1.0.exe',
        size: '9.98 MB'
      }
    ])
    expect(info?.files?.extras.map((file) => file.name)).toEqual([
      'Akalabeth-World-of-Doom-English-Manual-1.0.pdf',
      'Akalabeth-World-of-Doom-Wallpaper-1.0.jpg'
    ])
    expect(info?.installedFileIds).toEqual([
      '3e120cfa-85a7-4dc2-b487-e98b00cf3ecb'
    ])
  })

  it('uses Linux installers for the Linux platform', async () => {
    const info = await new ZoomLibraryManager().getInstallInfo(appName, 'linux')

    expect(info?.manifest.disk_size).toBe(5096079)
    expect(info?.files?.game[0]?.filename).toBe(
      'Akalabeth-World-of-Doom-English-1.0.tar.xz'
    )
  })

  it('resolves osx/mac requests to the Windows installer', async () => {
    const manager = new ZoomLibraryManager()

    for (const platform of ['osx', 'Mac', 'mac', 'darwin']) {
      const info = await manager.getInstallInfo(appName, platform)

      expect(info?.manifest.disk_size).toBe(10464788)
      expect(info?.files?.game[0]?.filename).toBe(
        'Akalabeth-World-of-Doom-English-Setup-1.0.exe'
      )
    }
  })

  it('serves cached install info without hitting the API again', async () => {
    const manager = new ZoomLibraryManager()
    const first = await manager.getInstallInfo(appName, 'windows')
    expect(first).toBeDefined()
    zoomUserMock.makeRequest.mockRejectedValue(new Error('network down'))
    const second = await manager.getInstallInfo(appName, 'windows')

    expect(second).toEqual(first)
    expect(zoomUserMock.makeRequest).toHaveBeenCalledTimes(1)
  })

  it('reads legacy install info cached under the bare app name', async () => {
    infoCache.set(appName, cachedInfo)

    const info = await new ZoomLibraryManager().getInstallInfo(
      appName,
      'windows'
    )

    expect(info).toEqual(cachedInfo)
    expect(zoomUserMock.makeRequest).not.toHaveBeenCalled()
    expect(infoCache.has(`${appName}_windows`)).toBe(true)
  })

  it('survives malformed installedFileIds values in the Zoom config', async () => {
    storedFileIds = null

    const info = await new ZoomLibraryManager().getInstallInfo(
      appName,
      'windows'
    )

    expect(info?.manifest.disk_size).toBe(10464788)
    expect(info?.installedFileIds).toBeUndefined()
  })

  it('loads install info even when the cached library entry is missing', async () => {
    libraryStore.get.mockReturnValue([])

    const info = await new ZoomLibraryManager().getInstallInfo(
      appName,
      'windows'
    )

    expect(info?.manifest.disk_size).toBe(10464788)
    expect(info?.game.title).toBe(appName)
  })

  it('returns undefined when the live lookup fails and nothing is cached', async () => {
    zoomUserMock.makeRequest.mockRejectedValue(
      new Error('Zoom API request failed')
    )

    await expect(
      new ZoomLibraryManager().getInstallInfo(appName, 'windows')
    ).resolves.toBeUndefined()
  })

  it('round-trips installed file ids between mac variants and windows', () => {
    const manager = new ZoomLibraryManager()
    const ids = ['3e120cfa-85a7-4dc2-b487-e98b00cf3ecb']

    manager.saveInstalledFileIds(appName, 'mac', ids)

    expect(storedFileIds).toEqual({ [appName]: { windows: ids } })
    for (const platform of ['windows', 'mac', 'osx', 'Mac', 'darwin']) {
      expect(manager.getInstalledFileIds(appName, platform)).toEqual(ids)
    }

    const otherIds = ['another-file-id']
    manager.saveInstalledFileIds(appName, 'windows', otherIds)
    for (const platform of ['darwin', 'osx', 'mac', 'windows']) {
      expect(manager.getInstalledFileIds(appName, platform)).toEqual(otherIds)
    }
  })

  it('reads legacy installed file ids stored under a raw mac key', () => {
    storedFileIds = {
      [appName]: {
        mac: ['ae222f51-92ab-4bf6-9126-aa5e88236f4d']
      }
    }

    const manager = new ZoomLibraryManager()
    for (const platform of ['windows', 'mac', 'osx', 'darwin']) {
      expect(manager.getInstalledFileIds(appName, platform)).toEqual([
        'ae222f51-92ab-4bf6-9126-aa5e88236f4d'
      ])
    }
  })

  it('finds installed file ids saved with a raw mac platform in getInstallInfo', async () => {
    const manager = new ZoomLibraryManager()
    manager.saveInstalledFileIds(appName, 'darwin', [
      '3e120cfa-85a7-4dc2-b487-e98b00cf3ecb'
    ])

    for (const platform of ['windows', 'mac', 'osx', 'Mac']) {
      const info = await manager.getInstallInfo(appName, platform)
      expect(info?.installedFileIds).toEqual([
        '3e120cfa-85a7-4dc2-b487-e98b00cf3ecb'
      ])
    }
  })

  it('keeps the description and extra info when building unified game info', () => {
    const game = new ZoomLibraryManager().zoomToUnifiedInfo({
      id: appName,
      slug: 'akalabeth-world-of-doom',
      name: 'Akalabeth: World of Doom',
      poster_url: 'https://www.zoom-platform.com/storage/2609/Akalabeth.png',
      description: 'Dive deep into dungeons.',
      store_url:
        'https://www.zoom-platform.com/product/akalabeth-world-of-doom',
      operating_systems: ['windows', 'mac', 'linux'],
      developers: ['Richard Garriot'],
      publishers: ['Richard Garriot']
    })

    expect(game.description).toBe('Dive deep into dungeons.')
    expect(game.extra?.about?.description).toBe('Dive deep into dungeons.')
  })
})
