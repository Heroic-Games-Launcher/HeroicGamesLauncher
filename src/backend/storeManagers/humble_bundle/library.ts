import { ExecResult, GameInfo, InstallInfo, LaunchOption } from 'common/types'
import { HumbleBundleUser } from './user'
import { logInfo, LogPrefix, logWarning } from 'backend/logger'
import { Order, OrderMap, Subproduct } from './constants'
import { apiInfoCache, gridImageCache, libraryStore } from './electronStores'
import HumbleBundleGame, { getGameInfo as getGameInfoGame } from './games'
import { LibraryManager, RunnerBackupPaths } from 'common/types/game_manager'

const defaultExecResult = {
  stderr: '',
  stdout: ''
}

export default class HumbleBundleLibraryManager implements LibraryManager {
  async init(): Promise<void> {
    await this.refresh()
  }

  getBackupPaths(): RunnerBackupPaths {
    // Login lives in session cookies
    return {
      credentials: [],
      libraryCache: []
    }
  }

  getGame(id: string): HumbleBundleGame {
    return new HumbleBundleGame(id)
  }

  async refresh(): Promise<ExecResult | null> {
    if (!(await HumbleBundleUser.isLoggedIn())) {
      return defaultExecResult
    }
    await refreshHumble()
    return defaultExecResult
  }

  getGameInfo(appName: string): GameInfo | undefined {
    return getGameInfoGame(appName)
  }

  async getInstallInfo(appName: string): Promise<InstallInfo | undefined> {
    const products = apiInfoCache.get('humble_api_info') || {}
    const product = products[appName]

    if (!product) {
      return undefined
    }

    const downloadStruct = product.downloads.find(
      (url) => url.platform == 'windows'
    )?.download_struct?.[0]
    const url = downloadStruct?.url?.web

    if (!url || !downloadStruct) {
      return undefined
    }

    const response = await fetch(url, { method: 'HEAD' })
    const size = response.headers.get('content-length')

    const downloadSize = size ? parseInt(size, 10) : 0

    return {
      manifest: {
        download_size: downloadSize,
        // we have no idea how much it takes on disk from the installer
        // this data doesn't exist in humble bundle so we give 1.2x the installer
        disk_size: downloadSize * 1.2,
        app_name: appName
      },
      game: {
        id: appName,
        version: downloadStruct.build_version || '',
        cloud_saves_supported: false,
        external_activation: '',
        app_name: appName,
        is_dlc: false,
        launch_options: [],
        path: '',
        owned_dlc: [],
        platform_versions: {
          Windows: ''
        },
        title: appName
      }
    }
  }

  listUpdateableGames(): Promise<string[]> {
    return Promise.resolve([])
  }

  changeVersionPinnedStatus(): void {
    logWarning('changeVersionPinnedStatus not implemented on Humble')
  }

  installState(): void {
    logWarning('installState not implemented on Humble')
  }

  getLaunchOptions(): LaunchOption[] | Promise<LaunchOption[]> {
    return []
  }

  async changeGameInstallPath(): Promise<void> {
    logWarning(`changeGameInstallPath not implemented on Humble Bundle`)
  }
}

// Parallel map, capped concurrency
async function mapConcurrent<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const index = next++
        results[index] = await fn(items[index])
      }
    }
  )
  await Promise.all(workers)
  return results
}

async function refreshHumble() {
  logInfo('Refreshing Humble bundle...', LogPrefix.HumbleBundle)
  if (!(await HumbleBundleUser.isLoggedIn())) {
    return
  }

  const cookie = await HumbleBundleUser.getCookies()
  const response = await fetch(
    'https://www.humblebundle.com/api/v1/user/order',
    { redirect: 'manual', headers: { cookie } }
  )

  // Legacy API may be gone
  if (
    !response.ok ||
    !response.headers.get('content-type')?.includes('application/json')
  ) {
    logWarning(
      ['Humble order API unavailable, status:', response.status],
      LogPrefix.HumbleBundle
    )
    return
  }

  const keys: string[] = (await response.json()).map(
    (r: { gamekey: string }) => r['gamekey']
  )
  const batchSize = 10
  const batches: string[][] = []
  for (let k = 0; k < keys.length; k += batchSize) {
    batches.push(keys.slice(k, k + batchSize))
  }

  const batchResults = await mapConcurrent(batches, 4, async (batch) => {
    const keysQuery = batch
      .map((key) => `gamekeys=${encodeURIComponent(key)}`)
      .join('&')
    const res = await fetch(
      `https://www.humblebundle.com/api/v1/orders?all_tpkds=true&${keysQuery}`,
      { headers: { cookie } }
    )
    return (await res.json()) as OrderMap
  })
  const orders: OrderMap = Object.assign({}, ...batchResults)

  const allOrders = Object.values(orders)
  const currentGames = libraryStore.get('games') || []
  const games = await extractGameInfoFromOrder(allOrders)
  const mergedGames = games.map((game) => {
    const existing = currentGames.find((g) => g.app_name === game.app_name)
    return {
      ...game,
      install: existing?.install ?? game.install,
      is_installed: existing?.is_installed || false
    }
  })
  libraryStore.set('games', mergedGames)
}

export async function extractGameInfoFromProduct(
  product: Subproduct
): Promise<GameInfo | null> {
  if (!isGame(product)) {
    return null
  }
  const image = await searchImage(product.human_name)
  return {
    runner: 'humble-bundle',
    app_name: product.machine_name,
    art_cover: image || '',
    art_square: image || '',
    folder_name: product.human_name,
    install: {
      is_dlc: false
    },
    is_installed: false,
    save_folder: '',
    canRunOffline: true,
    title: product.human_name,
    extra: {
      about: {
        description: product?.display_item?.['description-text'] || '',
        shortDescription: product?.display_item?.['description-text'] || ''
      },
      reqs: [],
      genres: []
    }
  }
}

async function extractGameInfoFromOrder(orders: Order[]) {
  const apiCache: { [key: string]: Subproduct } = {}
  // Dedupe across bundles
  const products: Subproduct[] = []
  for (const order of orders) {
    for (const product of order.subproducts) {
      if (apiCache[product.machine_name] || !isGame(product)) {
        continue
      }
      apiCache[product.machine_name] = product
      products.push(product)
    }
  }
  apiInfoCache.set('humble_api_info', { ...apiCache })

  const games = await mapConcurrent(products, 8, extractGameInfoFromProduct)
  return games.filter((game): game is GameInfo => game !== null)
}

function isGame(subproduct: Subproduct) {
  return subproduct.downloads.some((download) => {
    return (
      download.platform == 'windows' ||
      download.platform == 'linux' ||
      download.platform == 'mac'
    )
  })
}

async function searchImage(title: string) {
  const cachedImage = gridImageCache.get(title)
  if (cachedImage) {
    return cachedImage
  }

  try {
    const response = await fetch(
      `https://steamgrid.usebottles.com/api/search/${encodeURIComponent(title)}`
    )

    if (response.status === 200) {
      const steamGridImage = await response.json()

      if (steamGridImage && steamGridImage.startsWith('http')) {
        gridImageCache.set(title, steamGridImage)
        return steamGridImage
      }
    } else {
      return null
    }
  } catch {
    return null
  }
  return null
}
