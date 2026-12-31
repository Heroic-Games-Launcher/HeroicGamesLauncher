import { join } from 'path'

import { storeDirectory } from 'backend/storePaths'

const sideloadStorePath = storeDirectory('sideloadedStore', 'sideload_apps')
export const sideloadLibraryPath = join(sideloadStorePath, 'library.json')
