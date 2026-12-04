import {
  existsSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
  writeFileSync
} from 'graceful-fs'
import { createHash } from 'crypto'
import sanitize from 'sanitize-filename'
import { GameInfo } from 'common/types'
import { basename, dirname, extname, join } from 'path'
import { libraryManagerMap } from '../storeManagers'
import { downloadFile } from 'backend/utils'
import { createAbortController } from 'backend/utils/aborthandler/aborthandler'
import { heroicIconFolder as iconsFolder } from 'backend/constants/paths'
import { getGameOverrides } from 'backend/game_overrides'
import { logWarning, LogPrefix } from 'backend/logger'

function createImage(
  buffer: Buffer,
  outputFilePath: string
): string | undefined {
  try {
    writeFileSync(outputFilePath, buffer, {
      encoding: 'ascii'
    })
  } catch (error) {
    return `${error}`
  }
  return
}

async function downloadImage(
  imageURL: string,
  outputFilePath: string
): Promise<string | undefined> {
  try {
    await downloadFile({
      url: imageURL,
      dest: outputFilePath,
      abortSignal: createAbortController(imageURL).signal
    })
  } catch (error) {
    return `Donwloading of ${imageURL} failed with:\n${error}`
  }
  return
}

function removeImage(imagePath: string): string | undefined {
  try {
    unlinkSync(imagePath)
  } catch (error) {
    return `Removing of ${imagePath} failed with:\n${error}`
  }
  return
}

function checkImageExistsAlready(image: string): boolean {
  const extentions = ['.png', '.jpg']

  const imageName = basename(image).replace(extname(image), '')
  const dirName = dirname(image)

  const found = extentions.find((extention) => {
    return existsSync(join(dirName, imageName + extention))
  })

  return found !== undefined ? true : false
}

/**
 * Cache path for a user picked custom image. The URL hash is part of the
 * filename, so changing or clearing the override never reuses a stale file.
 */
function customIconPath(appName: string, customArt: string): string {
  const hash = createHash('sha256').update(customArt).digest('hex').slice(0, 16)
  return join(iconsFolder, `${sanitize(appName)}-custom-${hash}.jpg`)
}

/**
 * Removes cached custom images of this game, except the one passed in `keep`
 */
function removeStaleCustomIcons(appName: string, keep?: string) {
  const prefix = `${sanitize(appName)}-custom-`
  for (const file of readdirSync(iconsFolder)) {
    const fullPath = join(iconsFolder, file)
    if (file.startsWith(prefix) && fullPath !== keep) {
      removeImage(fullPath)
    }
  }
}

async function getIcon(appName: string, gameInfo: GameInfo) {
  if (!existsSync(iconsFolder)) {
    mkdirSync(iconsFolder)
  }

  // Prefer the custom user picked cover over the store one
  const customArt = getGameOverrides(appName)?.art_square
  removeStaleCustomIcons(
    appName,
    customArt ? customIconPath(appName, customArt) : undefined
  )

  if (customArt) {
    const customIcon = customIconPath(appName, customArt)
    if (existsSync(customIcon)) {
      return customIcon
    }
    const error = await downloadImage(
      customArt.replaceAll(' ', '%20'),
      customIcon
    )
    if (!error) {
      return customIcon
    }
    logWarning(
      [`Failed to download custom icon for ${appName}, using default:`, error],
      LogPrefix.Backend
    )
  }

  // By default use vertical image - art_square in jpg format
  let image = gameInfo.art_square.replaceAll(' ', '%20').replace('{ext}', 'jpg')
  let icon = `${iconsFolder}/${appName}.jpg`

  if (gameInfo.runner === 'gog') {
    const icoPath = join(
      gameInfo.install.install_path!,
      `goggame-${appName}.ico`
    )
    const linuxNativePath = join(
      gameInfo.install.install_path!,
      'support',
      'icon.png'
    )
    if (existsSync(icoPath)) {
      return icoPath
    } else if (existsSync(linuxNativePath)) {
      return linuxNativePath
    }
    const productApiData = await libraryManagerMap['gog'].getProductApi(appName)
    if (productApiData && productApiData.data.images?.icon) {
      image = 'https:' + productApiData.data.images?.icon
      icon = `${iconsFolder}/${appName}.png` // Allow transparency
    }
  }

  if (!checkImageExistsAlready(icon)) {
    const error = await downloadImage(image, icon)
    if (error) {
      logWarning(error, LogPrefix.Backend)
    }
  }
  return icon
}

export {
  createImage,
  downloadImage,
  removeImage,
  checkImageExistsAlready,
  getIcon
}
