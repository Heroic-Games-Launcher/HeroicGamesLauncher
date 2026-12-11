import CacheStore from 'backend/cache'
import { TypeCheckedStoreBackend } from 'backend/electron_store'
import { GameInfo } from 'common/types'
import { HumbleLibraryItem } from 'common/types/humble_bundle'

const configStore = new TypeCheckedStoreBackend('humbleConfigStore', {
  cwd: 'humble_bundle_store'
})

const installedStore = new TypeCheckedStoreBackend(
  'humbleBundleInstalledStore',
  {
    cwd: 'humble_bundle_installed'
  }
)

const libraryStore = new CacheStore<GameInfo[], 'games'>(
  'humble_bundle_library',
  null
)

const itemsCache = new CacheStore<HumbleLibraryItem[], 'items'>(
  'humble_bundle_items',
  null
)

const gridImageCache = new CacheStore<string>('humble_grid_cache')

export { configStore, installedStore, libraryStore, itemsCache, gridImageCache }
