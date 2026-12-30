import './index.css'

import { useCallback, useContext, useEffect, useState } from 'react'

import { GameInfo, GameStatus, MoveUnify, Runner } from 'common/types'
import { supportsCapability } from 'common/runnerCapabilities'

import { createNewWindow } from 'frontend/helpers'
import { repair } from 'frontend/helpers/library'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import { NavLink } from 'react-router-dom'

import { CircularProgress, SvgIcon } from '@mui/material'
import UninstallModal from 'frontend/components/UI/UninstallModal'
import SteamMoveModal from './SteamMoveModal'
import { steamCompatdataPrefix } from 'common/steamPrefix'
import GameContext from '../GameContext'
import { openInstallGameModal } from 'frontend/state/InstallGameModal'
import useGlobalState from 'frontend/state/GlobalStateV2'
import EditGameDialog from 'frontend/components/UI/EditGameDialog'

import {
  ArrowUpCircle,
  CircleCheck,
  ExternalLink,
  FileSearch,
  FolderOpen,
  HardDriveDownload,
  Info,
  Library,
  List,
  MonitorX,
  Pencil,
  PictureInPicture,
  ShoppingCart,
  Trash2,
  Wine
} from 'lucide-react'
import { Icon, MenuItem } from 'frontend/components/UI'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLinux, faSteam } from '@fortawesome/free-brands-svg-icons'

interface Props {
  appName: string
  isInstalled: boolean
  title: string
  storeUrl: string
  changelog?: string
  runner: Runner
  handleUpdate: () => void
  handleChangeLog: () => void
  disableUpdate: boolean
  onShowRequirements?: () => void
  onShowModifyInstall?: () => void
  gameInfo: GameInfo
}

export default function GamesSubmenu({
  appName,
  isInstalled,
  title,
  storeUrl,
  changelog,
  runner,
  handleUpdate,
  handleChangeLog,
  disableUpdate,
  onShowRequirements,
  onShowModifyInstall,
  gameInfo
}: Props) {
  const { refresh, platform, libraryStatus, showDialogModal } =
    useContext(ContextProvider)
  const { openGameCategoriesModal } = useGlobalState.keys(
    'openGameCategoriesModal'
  )
  const { is, gameSettings } = useContext(GameContext)
  const isWin = platform === 'win32'
  const isLinux = platform === 'linux'

  const [steamRefresh, setSteamRefresh] = useState<boolean>(false)
  const [addedToSteam, setAddedToSteam] = useState<boolean>(false)
  const [hasShortcuts, setHasShortcuts] = useState(false)
  const [eosOverlayEnabled, setEosOverlayEnabled] = useState<boolean>(false)
  const [eosOverlayRefresh, setEosOverlayRefresh] = useState<boolean>(false)
  const eosOverlayAppName = '98bc04bc842e4906993fd6d6644ffb8d'
  const [showUninstallModal, setShowUninstallModal] = useState(false)
  const [showSteamMoveModal, setShowSteamMoveModal] = useState(false)
  const [protonDBurl, setProtonDBurl] = useState(
    `https://www.protondb.com/search?q=${title}`
  )
  const [pcGamingWikiUrl, setPcGamingWikiUrl] = useState(
    `https://www.pcgamingwiki.com/w/index.php?search=${encodeURIComponent(title)}`
  )
  const { t } = useTranslation('gamepage')
  const isSideloaded = runner === 'sideload'
  const isThirdPartyManaged = !!gameInfo.thirdPartyManagedApp
  const canUpdate = supportsCapability(runner, 'update')
  const canRepair = supportsCapability(runner, 'repair')

  async function onMoveInstallYesClick() {
    const { defaultInstallPath } = await window.api.requestAppSettings()
    const path = await window.api.openDialog({
      buttonLabel: t('box.choose'),
      properties: ['openDirectory'],
      title: t('box.move.path'),
      defaultPath: defaultInstallPath
    })
    if (path) {
      await window.api.moveInstall({ appName, path, runner })
    }
  }

  // Progress and errors arrive through the game status, like other moves.
  async function moveSteamGame(path: string, unify?: MoveUnify) {
    const outcome = await window.api.moveInstall({
      appName,
      path,
      runner,
      // Required by the modal; only restarts a running Steam.
      restartSteam: true,
      unify
    })
    if (outcome?.warnings?.length) {
      showDialogModal({
        showDialog: true,
        title: t('box.warning.title', 'Warning'),
        message: (
          <div className="steamMoveMessage">
            {outcome.warnings.join('\n\n')}
          </div>
        ),
        buttons: [{ text: t('box.ok', 'OK') }]
      })
      return
    }
    if (!outcome?.duplicate) return
    // Installed in both libraries: offer to keep the destination's copy.
    showDialogModal({
      showDialog: true,
      title: t('box.move.steam-duplicate.title', 'Game already installed'),
      message: (
        <div className="steamMoveMessage">
          {t(
            'box.move.steam-duplicate.message',
            '{{game}} is already installed in the destination library:\n{{destination}}\n\nWhich copy do you want to keep? The other one is deleted.',
            { game: title, destination: path }
          )}
        </div>
      ),
      buttons: [
        {
          text: t(
            'box.move.steam-duplicate.keep-destination',
            'Keep destination copy'
          ),
          onClick: () => void moveSteamGame(path, 'destination')
        },
        {
          text: t('box.move.steam-duplicate.keep-source', 'Keep current copy'),
          onClick: () => void moveSteamGame(path, 'source')
        },
        { text: t('box.cancel', { ns: 'translation', defaultValue: 'Cancel' }) }
      ]
    })
  }

  function handleMoveInstall() {
    // Steam games only move between Steam libraries, picked in their own modal.
    if (runner === 'steam') {
      setShowSteamMoveModal(true)
      return
    }
    showDialogModal({
      showDialog: true,
      message: t('box.move.message'),
      title: t('box.move.title'),
      buttons: [
        { text: t('box.yes'), onClick: onMoveInstallYesClick },
        { text: t('box.no') }
      ]
    })
  }

  async function onChangeInstallYesClick() {
    const { defaultInstallPath } = await window.api.requestAppSettings()
    const path = await window.api.openDialog({
      buttonLabel: t('box.choose'),
      properties: ['openDirectory'],
      title: t('box.change.path'),
      defaultPath: defaultInstallPath
    })
    if (path) {
      await window.api.changeInstallPath({ appName, path, runner })
      await refresh(runner)
    }
  }

  function handleChangeInstall() {
    showDialogModal({
      showDialog: true,
      message: t('box.change.message'),
      title: t('box.change.title'),
      buttons: [
        { text: t('box.yes'), onClick: onChangeInstallYesClick },
        { text: t('box.no') }
      ]
    })
  }

  async function onRepairYesClick(appName: string) {
    await repair(appName, runner)
  }

  function handleRepair(appName: string) {
    showDialogModal({
      showDialog: true,
      message: t('box.repair.message'),
      title: t('box.repair.title'),
      buttons: [
        { text: t('box.yes'), onClick: async () => onRepairYesClick(appName) },
        { text: t('box.no') }
      ]
    })
  }

  function handleShortcuts() {
    if (hasShortcuts) {
      window.api.removeShortcut(appName, runner)
      return setHasShortcuts(false)
    }
    window.api.addShortcut(appName, runner, true)

    return setHasShortcuts(true)
  }

  function handleEdit() {
    if (isSideloaded) {
      openInstallGameModal({ appName, runner, gameInfo })
      return
    }

    showDialogModal({
      showDialog: true,
      title: t('edit-game.title', 'Edit Game'),
      message: (
        <EditGameDialog
          gameInfo={gameInfo}
          backdropClick={() => showDialogModal({ showDialog: false })}
        />
      )
    })
  }

  async function handleEosOverlay() {
    setEosOverlayRefresh(true)
    if (eosOverlayEnabled) {
      await window.api.disableEosOverlay(appName)
      setEosOverlayEnabled(false)
    } else {
      const initialEnableResult = await window.api.enableEosOverlay(appName)
      const { installNow } = initialEnableResult
      let { wasEnabled } = initialEnableResult

      if (installNow) {
        await window.api.installEosOverlay()
        wasEnabled = (await window.api.enableEosOverlay(appName)).wasEnabled
      }
      setEosOverlayEnabled(wasEnabled)
    }
    setEosOverlayRefresh(false)
  }

  async function handleAddToSteam() {
    setSteamRefresh(true)
    if (addedToSteam) {
      await window.api
        .removeFromSteam(appName, runner)
        .then((removed) => setAddedToSteam(!removed))
    } else {
      await window.api
        .addToSteam(appName, runner)
        .then((added) => setAddedToSteam(added))
    }
    setSteamRefresh(false)
  }

  useEffect(() => {
    // Check for game shortcuts on Steam
    window.api.isAddedToSteam(appName, runner).then((added) => {
      setAddedToSteam(added)
    })

    if (!isInstalled) {
      return
    }

    // Check for game shortcuts on desktop and start menu
    window.api.shortcutsExists(appName, runner).then((added) => {
      setHasShortcuts(added)
    })

    // only unix specific
    if (!isWin && runner === 'legendary') {
      // check if eos overlay is enabled
      const { status } =
        libraryStatus.filter(
          (game: GameStatus) => game.appName === eosOverlayAppName
        )[0] || {}
      setEosOverlayRefresh(status === 'installing')

      window.api
        .isEosOverlayEnabled(appName)
        .then((enabled) => setEosOverlayEnabled(enabled))
    }
  }, [isInstalled])

  useEffect(() => {
    // Get steam id and set direct proton db link
    window.api.getWikiGameInfo(title, appName, runner).then((info) => {
      const steamID = info?.pcgamingwiki?.steamID ?? info?.gamesdb?.steamID
      if (steamID) {
        setProtonDBurl(`https://www.protondb.com/app/${steamID}`)
        setPcGamingWikiUrl(
          `https://www.pcgamingwiki.com/api/appid.php?appid=${steamID}`
        )
      }
    })
  }, [title, appName])

  const refreshCircle = () => {
    return <CircularProgress className="MenuItem__spinner" />
  }

  const showModifyItem =
    onShowModifyInstall &&
    ['legendary', 'gog', 'steam'].includes(runner) &&
    isInstalled &&
    !isThirdPartyManaged

  const hasWine =
    isInstalled &&
    !is.win &&
    !is.native &&
    gameSettings?.wineVersion.type !== 'crossover'

  const onBrowseFiles = useCallback(() => {
    const path = gameInfo.install.install_path || gameInfo.folder_name

    if (path) {
      window.api.openFolder(path)
    }
  }, [gameInfo])

  const onBrowsePrefix = useCallback(() => {
    // Steam games ignore Heroic's Wine prefix: they use the custom folder from
    // their settings, else Steam's compatdata folder in the game's library.
    const path =
      runner === 'steam'
        ? gameSettings?.steamPrefix ||
          steamCompatdataPrefix(gameInfo.install.install_path, appName)
        : gameSettings?.winePrefix

    if (path) {
      window.api.openFolder(path)
    }
  }, [gameSettings, runner, gameInfo, appName])

  return (
    <>
      <div className="gameTools subMenuContainer">
        {showUninstallModal && (
          <UninstallModal
            appName={appName}
            runner={runner}
            onClose={() => setShowUninstallModal(false)}
            isDlc={false}
          />
        )}
        {showSteamMoveModal && (
          <SteamMoveModal
            installPath={gameInfo.install.install_path}
            onMove={(destination) => void moveSteamGame(destination)}
            onClose={() => setShowSteamMoveModal(false)}
          />
        )}
        <div className={`submenu`}>
          {isInstalled && (
            <>
              <MenuItem glyph={Pencil} onClick={async () => handleEdit()}>
                {isSideloaded
                  ? t('button.sideload.edit', 'Edit app/game')
                  : t('button.edit-game', 'Edit game')}
              </MenuItem>{' '}
              <MenuItem glyph={ExternalLink} onClick={() => handleShortcuts()}>
                {hasShortcuts
                  ? t('submenu.removeShortcut', 'Remove shortcuts')
                  : t('submenu.addShortcut', 'Add shortcut')}
              </MenuItem>
              <MenuItem
                glyph={Trash2}
                onClick={async () => setShowUninstallModal(true)}
                disabled={is.playing}
              >
                {t('button.uninstall', 'Uninstall')}
              </MenuItem>{' '}
              {canUpdate && !isSideloaded && !isThirdPartyManaged && (
                <MenuItem
                  glyph={ArrowUpCircle}
                  onClick={async () => handleUpdate()}
                  disabled={disableUpdate}
                >
                  {t('button.force_update', 'Force update if available')}
                </MenuItem>
              )}{' '}
              {!isSideloaded && !isThirdPartyManaged && (
                <MenuItem
                  glyph={HardDriveDownload}
                  onClick={async () => handleMoveInstall()}
                >
                  {t('submenu.move', 'Move game')}
                </MenuItem>
              )}{' '}
              {!isSideloaded && !isThirdPartyManaged && (
                <MenuItem
                  glyph={FileSearch}
                  onClick={async () => handleChangeInstall()}
                >
                  {t('submenu.change', 'Change install path')}
                </MenuItem>
              )}{' '}
              {canRepair && !isSideloaded && !isThirdPartyManaged && (
                <MenuItem
                  glyph={CircleCheck}
                  onClick={async () => handleRepair(appName)}
                >
                  {t('submenu.verify', 'Verify and repair')}
                </MenuItem>
              )}{' '}
              {isLinux &&
                runner === 'legendary' &&
                (eosOverlayRefresh ? (
                  refreshCircle()
                ) : (
                  <MenuItem glyph={PictureInPicture} onClick={handleEosOverlay}>
                    {eosOverlayEnabled
                      ? t('submenu.disableEosOverlay', 'Disable EOS overlay')
                      : t('submenu.enableEosOverlay', 'Enable EOS overlay')}
                  </MenuItem>
                ))}
            </>
          )}
          {/* Steam games already live in Steam */}
          {runner !== 'steam' &&
            (steamRefresh ? (
              refreshCircle()
            ) : (
              <MenuItem
                icon={
                  <SvgIcon>
                    <FontAwesomeIcon icon={faSteam} />
                  </SvgIcon>
                }
                onClick={async () => handleAddToSteam()}
              >
                {addedToSteam
                  ? t('submenu.removeFromSteam', 'Remove from Steam')
                  : t('submenu.addToSteam', 'Add to Steam')}
              </MenuItem>
            ))}
          <MenuItem
            glyph={List}
            onClick={() => openGameCategoriesModal(gameInfo)}
          >
            {t('submenu.categories', 'Categories')}
          </MenuItem>
          {!isSideloaded && storeUrl && (
            <NavLink
              className="MenuItem MenuItem--default"
              to={`/store-page?store-url=${storeUrl}`}
            >
              <span className="MenuItem__icon">
                <Icon glyph={ShoppingCart} size="md" />
              </span>
              <span className="MenuItem__label">{t('submenu.store')}</span>
            </NavLink>
          )}
          {!isSideloaded && !!changelog?.length && (
            <MenuItem glyph={Info} onClick={() => handleChangeLog()}>
              {t('button.changelog', 'Show changelog')}
            </MenuItem>
          )}{' '}
          {!isSideloaded && isLinux && (
            <MenuItem
              icon={
                <SvgIcon>
                  <FontAwesomeIcon icon={faLinux} />
                </SvgIcon>
              }
              onClick={() => createNewWindow(protonDBurl)}
            >
              {t('submenu.protondb', 'Check compatibility')}
            </MenuItem>
          )}
          {!isSideloaded && (
            <MenuItem
              glyph={Library}
              onClick={() => createNewWindow(pcGamingWikiUrl)}
            >
              {t('submenu.pcgamingwiki', 'PCGamingWiki')}
            </MenuItem>
          )}
          {onShowRequirements && (
            <MenuItem
              glyph={MonitorX}
              onClick={async () => onShowRequirements()}
            >
              {t('game.requirements', 'System requirements')}
            </MenuItem>
          )}
          {showModifyItem && (
            <MenuItem
              glyph={HardDriveDownload}
              onClick={async () => onShowModifyInstall()}
            >
              {t('game.modify', 'Modify installation')}
            </MenuItem>
          )}
          {isInstalled && (
            <MenuItem glyph={FolderOpen} onClick={async () => onBrowseFiles()}>
              {t('button.browse_files', 'Browse files')}
            </MenuItem>
          )}
          {hasWine && (
            <MenuItem glyph={Wine} onClick={async () => onBrowsePrefix()}>
              {t('button.browse_wine_prefix', 'Browse Wine prefix')}
            </MenuItem>
          )}
        </div>
      </div>
    </>
  )
}
