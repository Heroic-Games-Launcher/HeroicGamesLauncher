import { join } from 'path'

import { storeDirectory } from 'backend/storePaths'

const zoomStorePath = storeDirectory('zoomConfigStore', 'zoom_store')
export const zoomConfigPath = join(zoomStorePath, 'config.json')
export const embedUrl = 'https://www.zoom-platform.com'
export const apiUrl = 'https://www.zoom-platform.com'
export const tokenPath = join(zoomStorePath, '.zoom.token')
