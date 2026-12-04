import { app, nativeImage, shell } from 'electron'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rm,
  unlink,
  unlinkSync,
  writeFile,
  writeFileSync
} from 'graceful-fs'
import { IconIcns, IconIco } from '@shockpkg/icon-encoder'
import { join } from 'path'
import { logError, logInfo, LogPrefix } from 'backend/logger'
import { GlobalConfig } from '../../config'
import { GameInfo } from 'common/types'
import { getIcon } from '../utils'
import { addNonSteamGame } from '../nonesteamgame/nonesteamgame'
import { buildMacOsShortcutLaunchCommand } from './macos_shortcut'
import sanitize from 'sanitize-filename'
import { libraryManagerMap } from 'backend/storeManagers'
import { isMac } from 'backend/constants/environment'
import {
  userHome,
  heroicIconFolder as iconsFolder
} from 'backend/constants/paths'
import { getGameOverrides } from 'backend/game_overrides'
import type { Game } from 'common/types/game_manager'

/**
 * Adds a desktop shortcut to $HOME/Desktop and to /usr/share/applications
 * so that the game can be opened from the start menu and the desktop folder.
 * Both can be disabled with addDesktopShortcuts and addStartMenuShortcuts
 * @async
 * @public
 */
async function addShortcuts(game: Game, fromMenu?: boolean) {
  const gameInfo = game.getGameInfo()
  if (gameInfo.install.is_dlc) return

  const { app_name, runner, title } = gameInfo

  logInfo(`Adding shortcuts for ${title}`, LogPrefix.Backend)
  const { addDesktopShortcuts, addStartMenuShortcuts, addSteamShortcuts } =
    GlobalConfig.get().getSettings()

  if (addSteamShortcuts && runner !== 'steam') {
    addNonSteamGame(game)
  }

  const launchWithProtocol = `heroic://launch?appName=${app_name}&runner=${runner}`
  const [desktopFile, menuFile] = shortcutFiles(gameInfo.title)
  if (!desktopFile || !menuFile) {
    return
  }

  switch (process.platform) {
    case 'linux': {
      const icon = await getIcon(gameInfo.app_name, gameInfo)
      const shortcut = `[Desktop Entry]
Name=${gameInfo.title}
Exec=xdg-open ${launchWithProtocol}
Terminal=false
Type=Application
Icon=${icon}
Categories=Game;
`

      if (addDesktopShortcuts || fromMenu) {
        //777 = -rwxrwxrwx
        writeFile(desktopFile, shortcut, { mode: 0o777 }, () => {
          logInfo(`Shortcut saved on ${desktopFile}`, LogPrefix.Backend)
        })
      }
      if (addStartMenuShortcuts || fromMenu) {
        writeFile(menuFile, shortcut, () => {
          logInfo(`Shortcut saved on ${menuFile}`, LogPrefix.Backend)
        })
      }
      break
    }
    case 'win32': {
      const shortcutOptions: Electron.ShortcutDetails = {
        target: launchWithProtocol
      }
      let executable = gameInfo.install.executable
      if (gameInfo.runner === 'gog') {
        executable = libraryManagerMap['gog'].getExecutable(gameInfo.app_name)
      }

      // Prefer the custom user picked cover over the executable's embedded icon
      const customArt = getGameOverrides(gameInfo.app_name)?.art_square
      const icoPath = customArt
        ? await convertPngToICO(gameInfo.app_name, gameInfo, iconsFolder)
        : undefined

      if (icoPath) {
        shortcutOptions.icon = icoPath
        shortcutOptions.iconIndex = 0
      } else if (executable) {
        let icon: string
        if (
          'install_path' in gameInfo.install &&
          gameInfo.install.install_path
        ) {
          icon = join(gameInfo.install.install_path, executable)
        } else {
          icon = executable
        }
        shortcutOptions.icon = icon
        shortcutOptions.iconIndex = 0
      }

      if (addDesktopShortcuts || fromMenu) {
        shell.writeShortcutLink(desktopFile, shortcutOptions)
      }

      if (addStartMenuShortcuts || fromMenu) {
        shell.writeShortcutLink(menuFile, shortcutOptions)
      }
      break
    }
    case 'darwin': {
      if (addStartMenuShortcuts || fromMenu) {
        await generateMacOsApp(gameInfo)
      }
      break
    }
  }
}

/**
 * Removes a desktop shortcut from $HOME/Desktop and to $HOME/.local/share/applications
 * @async
 * @public
 */
async function removeShortcuts(game: Game) {
  const gameInfo = game.getGameInfo()
  if (gameInfo.install.is_dlc) return

  const [desktopFile, menuFile] = shortcutFiles(gameInfo.title)

  if (desktopFile && !isMac) {
    unlink(desktopFile, () =>
      logInfo('Desktop shortcut removed', LogPrefix.Backend)
    )
  }

  if (menuFile) {
    if (isMac) {
      rm(menuFile, { recursive: true, force: true }, () =>
        logInfo('Applications shortcut removed', LogPrefix.Backend)
      )
      return
    }
    unlink(menuFile, () =>
      logInfo('Applications shortcut removed', LogPrefix.Backend)
    )
  }
}

function shortcutFiles(gameTitle: string) {
  let desktopFile
  let menuFile

  gameTitle = sanitize(gameTitle)

  switch (process.platform) {
    case 'linux': {
      desktopFile = `${app.getPath('desktop')}/${gameTitle}.desktop`
      menuFile = `${userHome}/.local/share/applications/${gameTitle}.desktop`
      break
    }
    case 'win32': {
      desktopFile = `${app.getPath('desktop')}\\${gameTitle}.lnk`
      menuFile = `${app.getPath(
        'appData'
      )}\\Microsoft\\Windows\\Start Menu\\Programs\\${gameTitle}.lnk`
      break
    }
    case 'darwin':
      menuFile = join(userHome, 'Applications', `${gameTitle}.app`)
      desktopFile = menuFile
      break
  }

  return [desktopFile, menuFile]
}

async function generateMacOsApp(gameInfo: GameInfo) {
  const { app_name, runner } = gameInfo

  logInfo('Generating macOS shortcut', LogPrefix.Backend)

  // shortcutFiles => [desktop, menu] on mac, we don't add desktop shortcut
  const appShortcut = shortcutFiles(gameInfo.title)[1]
  const macOSFolder = `${appShortcut}/Contents/MacOS`
  const resourcesFolder = `${appShortcut}/Contents/Resources`
  const plistFile = `${appShortcut}/Contents/Info.plist`

  // create the .app folder
  if (appShortcut && !existsSync(appShortcut)) {
    mkdirSync(appShortcut, { recursive: true })
  }

  if (!existsSync(resourcesFolder)) {
    mkdirSync(resourcesFolder, { recursive: true })
  }

  // convert the icon to icns
  const isIconIcns = await convertPngToICNS(app_name, gameInfo, resourcesFolder)

  // if the icon was converted, we can continue
  if (isIconIcns) {
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
	<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
	<plist version="1.0">
	<dict>
		<key>CFBundleExecutable</key>
		<string>run.sh</string>
		<key>CFBundleIconFile</key>
		<string>shortcut.icns</string>
		<key>CFBundleInfoDictionaryVersion</key>
		<string>1.0</string>
		<key>CFBundlePackageType</key>
		<string>APPL</string>
		<key>CFBundleSignature</key>
		<string>????</string>
		<key>CFBundleVersion</key>
		<string>1.0</string>
	</dict>
	</plist>
  `
    // create the macOS folder
    mkdirSync(macOSFolder, { recursive: true })

    // write plist file
    writeFileSync(plistFile, plist)

    // write the run.sh file
    const launchCommand = buildMacOsShortcutLaunchCommand(
      app.getPath('exe'),
      app_name,
      runner
    )
    const shortcut = `#!/bin/bash
    # autogenerated file - do not edit

      ${launchCommand}
    `
    writeFileSync(`${macOSFolder}/run.sh`, shortcut)

    // make the run.sh file executable
    chmodSync(`${macOSFolder}/run.sh`, '755')
  } else {
    logError('Error generating MacOS App', LogPrefix.Backend)
    // remove the .app folder
    if (appShortcut) {
      rm(appShortcut, { recursive: true }, () =>
        logInfo('Temporary MacOS App removed', LogPrefix.Backend)
      )
    }
  }
}

async function convertPngToICNS(
  app_name: string,
  gameInfo: GameInfo,
  dest: string
) {
  try {
    const iconPath = await getIcon(app_name, gameInfo)
    const iconBuffer = readFileSync(iconPath)
    const pngTemp = `${dest}/shortcut.png`
    const temp = nativeImage
      .createFromBuffer(iconBuffer)
      .resize({ width: 512 })
      .crop({ x: 0, y: 0, width: 512, height: 512 })
      .toPNG()

    writeFileSync(pngTemp, temp)

    const shortcut = `${dest}/shortcut.icns`
    const icns = new IconIcns()
    icns.addFromPng(readFileSync(pngTemp), ['ic11'], true)
    writeFileSync(shortcut, icns.encode())
    unlinkSync(pngTemp)

    return true
  } catch (error) {
    logError(['Error converting icon to icns:', error], LogPrefix.Backend)
    return false
  }
}

async function convertPngToICO(
  app_name: string,
  gameInfo: GameInfo,
  dest: string
): Promise<string | undefined> {
  try {
    const iconPath = await getIcon(app_name, gameInfo)
    const image = nativeImage.createFromPath(iconPath)
    if (image.isEmpty()) {
      throw new Error(`Could not read image ${iconPath}`)
    }

    // Center-crop to a square, then scale to the largest ICO size
    const { width, height } = image.getSize()
    const side = Math.min(width, height)
    const png = image
      .crop({
        x: Math.floor((width - side) / 2),
        y: Math.floor((height - side) / 2),
        width: side,
        height: side
      })
      .resize({ width: 256, height: 256 })
      .toPNG()

    const icoPath = join(dest, `${sanitize(app_name)}-shortcut.ico`)
    const ico = new IconIco()
    ico.addFromPng(png, null, false)
    writeFileSync(icoPath, ico.encode())

    return icoPath
  } catch (error) {
    logError(['Error converting icon to ico:', error], LogPrefix.Backend)
    return undefined
  }
}

export { removeShortcuts, addShortcuts, shortcutFiles }
