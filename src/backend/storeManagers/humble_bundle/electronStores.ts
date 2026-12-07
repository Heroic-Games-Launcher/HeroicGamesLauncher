import CacheStore from 'backend/cache'
import { TypeCheckedStoreBackend } from 'backend/electron_store'
import { GameInfo } from 'common/types'
import { OrderMap } from './constants'

const configStore = new TypeCheckedStoreBackend('humbleConfigStore', {
  cwd: 'humble_bundle_store'
})

const installedStore = new TypeCheckedStoreBackend(
  'humbleBundleInstalledStore',
  {
    cwd: 'humble_bundle_store'
  }
)

const libraryStore = new CacheStore<GameInfo[], 'games'>(
  'humble_bundle_library',
  null
)

const ordersCache = new CacheStore<OrderMap, 'orders'>(
  'humble_bundle_orders',
  null
)

const gridImageCache = new CacheStore<string>('humble_grid_cache')

export {
  configStore,
  installedStore,
  libraryStore,
  ordersCache,
  gridImageCache
}
