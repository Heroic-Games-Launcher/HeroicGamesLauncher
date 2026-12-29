import './index.css'

import {
  useContext,
  CSSProperties,
  useMemo,
  useRef,
  useState,
  useEffect
} from 'react'

import { FavouriteGame, GameInfo, Runner } from 'common/types'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowUpCircle,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Heart,
  HeartOff,
  List,
  ListX,
  MoreVertical,
  Pencil,
  Play,
  Settings,
  Store,
  Trash2,
  Users,
  X
} from 'lucide-react'
import {
  getGameInfo,
  getProgress,
  getStoreName,
  sendKill
} from 'frontend/helpers'
import { install, launch, updateGame } from 'frontend/helpers/library'
import { isGameHidden, isHiddenByDefault } from 'frontend/helpers/hiddenGames'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import {
  Badge,
  CachedImage,
  GameActionButton,
  Icon,
  StoreBadge,
  SvgButton,
  Tooltip
} from 'frontend/components/UI'
import ContextMenu, { Item } from '../ContextMenu'
import { hasProgress } from 'frontend/hooks/hasProgress'

import classNames from 'classnames'
import CloudSyncStatus from 'frontend/components/UI/CloudSyncStatus'
import UninstallModal from 'frontend/components/UI/UninstallModal'
import { getCardStatus, getImageFormatting } from './constants'
import { useStorePage } from './useStorePage'
import { hasStatus } from 'frontend/hooks/hasStatus'
import fallBackImage from 'frontend/assets/heroic_card.jpg'
import LibraryContext from '../../LibraryContext'
import { formatSize } from 'common/format'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import useGlobalState from 'frontend/state/GlobalStateV2'
import EditGameDialog from 'frontend/components/UI/EditGameDialog'
import { openInstallGameModal } from 'frontend/state/InstallGameModal'

interface Card {
  buttonClick: () => void
  hasUpdate: boolean
  isRecent: boolean
  justPlayed: boolean
  gameInfo: GameInfo
  forceCard?: boolean
  dataTour?: string
}

const storage: Storage = window.localStorage

const PENDING_STATUSES = ['launching', 'syncing-saves', 'uninstalling']

const GameCard = ({
  hasUpdate,
  buttonClick,
  forceCard,
  isRecent = false,
  justPlayed = false,
  gameInfo: gameInfoFromProps,
  dataTour
}: Card) => {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // render an empty div until the card enters the viewport
    // check GameList for the other side of this detection
    const callback = (e: CustomEvent<{ appNames: string[] }>) => {
      if (e.detail.appNames.includes(gameInfoFromProps.app_name)) {
        setVisible(true)
      }
    }

    window.addEventListener('visible-cards', callback)

    return () => {
      window.removeEventListener('visible-cards', callback)
    }
  }, [])

  const [gameInfo, setGameInfo] = useState<GameInfo>(gameInfoFromProps)
  const [showUninstallModal, setShowUninstallModal] = useState(false)
  const [isLaunching, setIsLaunching] = useState(false)
  // A cover fetched from the store API to replace a missing/unreachable Steam
  // library image (see handleCoverError).
  const [steamCover, setSteamCover] = useState<string>()
  const triedSteamCover = useRef(false)
  const coverErrorCount = useRef(0)

  const { t } = useTranslation('gamepage')
  const { t: t2 } = useTranslation()

  const navigate = useNavigate()

  const {
    hiddenGames,
    favouriteGames,
    showDialogModal,
    activeController,
    connectivity
  } = useContext(ContextProvider)
  const { openGameSettingsModal, openGameLogsModal, openGameCategoriesModal } =
    useGlobalState.keys(
      'openGameSettingsModal',
      'openGameLogsModal',
      'openGameCategoriesModal'
    )

  const { layout } = useContext(LibraryContext)

  const {
    art_logo: logo = undefined,
    app_name: appName,
    runner,
    is_installed: isInstalled,
    install: gameInstallInfo
  } = { ...gameInfoFromProps }
  const title = gameInfoFromProps.overrides?.title || gameInfoFromProps.title
  const art_cover =
    gameInfoFromProps.overrides?.art_cover || gameInfoFromProps.art_cover
  const cover =
    gameInfoFromProps.overrides?.art_square || gameInfoFromProps.art_square

  // Steam's library_600x900 portrait is often missing
  // only after its real CDN URL fails fetch a wiki portrait.
  const handleCoverError = (): void => {
    if (runner !== 'steam' || triedSteamCover.current) return
    coverErrorCount.current += 1
    if (coverErrorCount.current < 2) return
    triedSteamCover.current = true
    if (cover?.startsWith('http')) {
      void window.api.removeImageFromCache(cover)
    }
    window.api
      .getWikiGameInfo(gameInfo.title, appName, runner)
      .then((info) => {
        // No art anywhere: Heroic's card
        setSteamCover(info?.pcgamingwiki?.cover || fallBackImage)
      })
      .catch(() => setSteamCover(fallBackImage))
  }

  // No art anywhere: Heroic's card
  const handleCoverGone = (): void => {
    if (runner === 'steam' && steamCover !== fallBackImage) {
      setSteamCover(fallBackImage)
    }
  }

  const isInstallable =
    gameInfo.installable === undefined || gameInfo.installable // If it's undefined we assume it's installable

  const itchioStatus = gameInfo.itchio_status
  // Owned games need no tag; only hint when the game is free or not owned.
  const showItchioStatus =
    !!gameInfo.itchio_source &&
    (itchioStatus === 'free' || itchioStatus === 'unowned')
  const itchioLocked = itchioStatus === 'unowned' && !isInstalled

  const [progress, previousProgress] = hasProgress(appName, runner)
  const units = useDisplayUnits((state) => state.units)
  const installSizeBytes = gameInstallInfo?.install_size_bytes
  const size =
    installSizeBytes !== undefined
      ? formatSize(installSizeBytes, units)
      : (gameInstallInfo?.install_size ?? '0')

  const { status, folder, label } = hasStatus(gameInfo, size)

  const isBrowserGame = gameInfo.install.platform === 'Browser'

  useEffect(() => {
    setIsLaunching(false)
    const updateGameInfo = async () => {
      const newInfo = await getGameInfo(appName, runner)
      if (newInfo) {
        setGameInfo(newInfo)
      }
    }
    updateGameInfo()
  }, [status])

  async function handleUpdate() {
    if (gameInfo.runner !== 'sideload')
      updateGame({ appName, runner, gameInfo })
  }

  const itchioBundle = gameInfo.itchio_source === 'bundle'

  const itchioStatusLabel =
    itchioStatus === 'free'
      ? t('itchio.status.free', 'Free')
      : itchioStatus === 'unowned'
        ? t('itchio.status.unowned', 'Not owned')
        : ''

  const storePage = useStorePage(gameInfo, () => {
    showDialogModal({
      title: t('submenu.store', 'Store Page'),
      message: t(
        'submenu.store-unavailable',
        'The store page is unavailable for this game. Please try again later.'
      ),
      buttons: [{ text: t2('box.ok', 'OK') }]
    })
  })

  function openGameDetails() {
    if (itchioLocked) {
      openItchioLockedModal()
      return
    }
    void navigate(`/gamepage/${runner}/${appName}`, { state: { gameInfo } })
  }

  async function addItchioGameToCatalog() {
    const result = await window.api.itchioAddGameToCatalog(appName)
    if (result.status === 'done') {
      showDialogModal({
        title: t('itchio.catalog.added.title', 'Added to your catalog'),
        message: t(
          'itchio.catalog.added.message',
          'The game was added to your "heroic" collection on itch.io.'
        ),
        buttons: [{ text: t2('box.ok', 'OK') }]
      })
      return
    }
    showDialogModal({
      title: t('itchio.catalog.failed.title', 'Could not add to your catalog'),
      message: result.error ?? '',
      buttons: [{ text: t2('box.ok', 'OK') }]
    })
  }

  function openItchioLockedModal() {
    showDialogModal({
      title: t('itchio.locked.title', 'Not available in Heroic'),
      message: t(
        'itchio.locked.message',
        "Heroic can't install this game because you don't own it and it isn't free on itch.io. You can add it to your itch.io catalog to keep it in this library."
      ),
      buttons: [
        {
          text: t('itchio.locked.add', 'Add to catalog'),
          onClick: () => void addItchioGameToCatalog()
        },
        {
          text: t('itchio.locked.open', 'Open on itch.io'),
          onClick: () => {
            if (gameInfo.store_url)
              window.api.openExternalUrl(gameInfo.store_url)
          }
        },
        { text: t2('box.cancel', 'Cancel') }
      ]
    })
  }

  const grid = forceCard || layout === 'grid'

  const {
    isInstalling,
    isMoving,
    notSupportedGame,
    isUninstalling,
    isQueued,
    isPlaying,
    notAvailable,
    isUpdating,
    haveStatus
  } = getCardStatus(status)

  // A move fills the cover in like an install does.
  const installingGrayscale =
    isInstalling || isMoving ? `${125 - getProgress(progress)}%` : '100%'

  const handleRemoveFromQueue = () => {
    window.api.removeFromDMQueue(appName)
  }

  const renderIcon = () => {
    if (!isInstallable) {
      return (
        <GameActionButton
          iconOnly={grid}
          action="unavailable"
          label={t(
            'label.game.not-installable-game',
            'Game is NOT Installable'
          )}
        />
      )
    }

    if (notSupportedGame) {
      return (
        <GameActionButton
          iconOnly={grid}
          action="unavailable"
          label={t(
            'label.game.third-party-game',
            'Third-Party Game NOT Supported'
          )}
        />
      )
    }
    if (isUninstalling) {
      return (
        <GameActionButton
          action="busy"
          iconOnly={grid}
          label={t('status.uninstalling')}
        />
      )
    }
    if (isQueued) {
      return (
        <GameActionButton
          iconOnly={grid}
          action="queue"
          label={t('button.queue.remove', 'Remove from Queue')}
          onClick={() => handleRemoveFromQueue()}
        />
      )
    }
    if (isPlaying) {
      return (
        <GameActionButton
          iconOnly={grid}
          action="stop"
          label={t('label.playing.stop')}
          title={`${t('label.playing.stop')} (${title})`}
          onClick={() => handlePlay(runner)}
        />
      )
    }
    if (isInstalling || isQueued) {
      return (
        <GameActionButton
          iconOnly={grid}
          action="cancel"
          label={t('button.cancel')}
          title={`${t('button.cancel')} (${title})`}
          onClick={() => handlePlay(runner)}
        />
      )
    }
    if (isInstalled) {
      const disabled =
        isLaunching ||
        ['syncing-saves', 'launching', 'winetricks', 'redist'].includes(status!)
      return (
        <GameActionButton
          iconOnly={grid}
          action={notAvailable ? 'unavailable' : 'play'}
          label={
            notAvailable
              ? t('status.unavailable', 'Not available')
              : t('button.play', 'Play')
          }
          title={
            notAvailable
              ? t('status.unavailable', 'Not available')
              : `${t('label.playing.start')} (${title})`
          }
          disabled={disabled}
          onClick={() => handlePlay(runner)}
        />
      )
    }
    return (
      <GameActionButton
        iconOnly={grid}
        action="install"
        variant={grid ? undefined : 'ghost'}
        label={t('button.install')}
        title={`${t('button.install')} (${title})`}
        onClick={() => buttonClick()}
      />
    )
  }

  const isHiddenGame = useMemo(
    () => isGameHidden(gameInfo, hiddenGames),
    [hiddenGames, gameInfo]
  )

  const isFavouriteGame = useMemo(() => {
    return !!favouriteGames.list.find(
      (favouriteGame: FavouriteGame) => favouriteGame.appName === appName
    )
  }, [favouriteGames, appName])

  const onUninstallClick = function () {
    setShowUninstallModal(true)
  }

  const isSideloaded = runner === 'sideload'

  const handleEdit = () => {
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

  const items: Item[] = [
    {
      // remove from install queue
      label: t('button.queue.remove'),
      onclick: () => handleRemoveFromQueue(),
      show: isQueued && !isInstalling,
      icon: <Icon glyph={X} size="md" />
    },
    {
      // stop if running
      label: t('label.playing.stop'),
      onclick: async () => handlePlay(runner),
      show: isPlaying,
      icon: <Icon glyph={X} size="md" />
    },
    {
      // launch game
      label: t('label.playing.start'),
      onclick: async () => handlePlay(runner),
      show: isInstalled && !isPlaying && !isUpdating && !isQueued,
      icon: <Icon glyph={Play} size="md" />
    },
    {
      // update
      label: t('button.update', 'Update'),
      onclick: async () => handleUpdate(),
      show: hasUpdate && !isUpdating && !isQueued,
      icon: <Icon glyph={ArrowUpCircle} size="md" />
    },
    {
      // install
      label: t('button.install'),
      onclick: () => buttonClick(),
      show: !isInstalled && !isQueued && isInstallable,
      icon: <Icon glyph={Download} size="md" />
    },
    {
      // cancel installation/update
      label: t('button.cancel'),
      onclick: async () => handlePlay(runner),
      show: isInstalling || isUpdating,
      icon: <Icon glyph={X} size="md" />
    },
    {
      // open the game page
      label: t('button.details', 'Details'),
      onclick: openGameDetails,
      show: true,
      icon: <Icon glyph={ExternalLink} size="md" />
    },
    {
      label: t('submenu.store', 'Store Page'),
      ...storePage,
      icon: <Icon glyph={Store} size="md" />
    },
    {
      // settings
      label: t('submenu.settings', 'Settings'),
      onclick: () => openGameSettingsModal(gameInfo),
      show: isInstalled && !isUninstalling && !isBrowserGame,
      icon: <Icon glyph={Settings} size="md" />
    },
    {
      label: t('submenu.logs', 'Logs'),
      onclick: () => openGameLogsModal(gameInfo),
      show: isInstalled && !isUninstalling && !isBrowserGame,
      icon: <Icon glyph={FileText} size="md" />
    },
    {
      label: isSideloaded
        ? t('button.sideload.edit', 'Edit App/Game')
        : t('edit-game.title', 'Edit Game'),
      onclick: handleEdit,
      show: true,
      icon: <Icon glyph={Pencil} size="md" />
    },
    {
      // hide
      label: t('button.hide_game', 'Hide Game'),
      onclick: () => hiddenGames.add(appName, title),
      show: !isHiddenGame,
      icon: <Icon glyph={EyeOff} size="md" />
    },
    {
      // unhide
      label: t('button.unhide_game', 'Unhide Game'),
      onclick: () =>
        hiddenGames.remove(
          appName,
          isHiddenByDefault(gameInfo) ? title : undefined
        ),
      show: isHiddenGame,
      icon: <Icon glyph={Eye} size="md" />
    },
    {
      label: t('button.add_to_favourites', 'Add To Favourites'),
      onclick: () => favouriteGames.add(appName, title),
      show: !isFavouriteGame,
      icon: <Icon glyph={Heart} size="md" />
    },
    {
      label: t('submenu.categories', 'Categories'),
      onclick: () => openGameCategoriesModal(gameInfo),
      show: true,
      icon: <Icon glyph={List} size="md" />
    },
    {
      label: t('button.remove_from_favourites', 'Remove From Favourites'),
      onclick: () => favouriteGames.remove(appName),
      show: isFavouriteGame,
      icon: <Icon glyph={HeartOff} size="md" />
    },
    {
      label: t('button.remove_from_recent', 'Remove From Recent'),
      onclick: async () => window.api.removeRecentGame(appName),
      show: isRecent,
      icon: <Icon glyph={ListX} size="md" />
    },
    {
      // uninstall
      label: t('button.uninstall'),
      onclick: onUninstallClick,
      show: isInstalled && !isUpdating && !isPlaying,
      icon: <Icon glyph={Trash2} size="md" />,
      tone: 'danger'
    }
  ]

  const wrapperClasses = classNames(grid ? 'gameCard' : 'gameListItem', {
    installed: isInstalled,
    hidden: isHiddenGame,
    notAvailable: notAvailable,
    gamepad: activeController,
    justPlayed: justPlayed
  })

  const imgClasses = classNames('gameImg', { installed: isInstalled })
  const logoClasses = classNames('gameLogo', { installed: isInstalled })

  const showUpdateButton =
    hasUpdate && !isUpdating && !isQueued && !notAvailable

  if (!visible) {
    return (
      <div
        className={wrapperClasses}
        data-app-name={appName}
        data-invisible={true}
        data-tour={dataTour}
      ></div>
    )
  }

  return (
    <div className="gameCardWrapper">
      {showUninstallModal && (
        <UninstallModal
          appName={appName}
          runner={runner}
          isDlc={Boolean(gameInfo.install.is_dlc)}
          onClose={() => setShowUninstallModal(false)}
        />
      )}
      <ContextMenu items={items} className="gameCardMenu">
        <div
          className={wrapperClasses}
          data-app-name={appName}
          data-tour={dataTour}
        >
          {haveStatus && !notAvailable ? (
            <Badge
              variant="success"
              onOverlay
              className={classNames('gameCardStatus', {
                'gameCardStatus--pending': PENDING_STATUSES.includes(status!)
              })}
            >
              {label}
            </Badge>
          ) : (
            gameInfo.storeStatus && (
              <Badge
                variant="warning"
                onOverlay
                className="gameCardStatus gameCardStatus--store"
              >
                {gameInfo.storeStatus === 'removed'
                  ? t('status.removed', 'Removed')
                  : t('status.delisted', 'Delisted')}
              </Badge>
            )
          )}
          <Link
            to={`/gamepage/${runner}/${appName}`}
            state={{ gameInfo }}
            onClick={(event) => {
              if (!itchioLocked) return
              event.preventDefault()
              openItchioLockedModal()
            }}
            style={
              { '--installing-effect': installingGrayscale } as CSSProperties
            }
          >
            <StoreBadge runner={runner} />
            {gameInfo.isFamilyShare && (
              <Tooltip
                content={t('label.steam-family-share', 'Steam Family Sharing')}
                asChild
              >
                <span className="family-share-icon">
                  <Users />
                </span>
              </Tooltip>
            )}
            {justPlayed ? (
              <CachedImage
                src={art_cover || fallBackImage}
                className="justPlayedImg"
                alt={title}
              />
            ) : (
              <CachedImage
                src={
                  grid
                    ? steamCover || getImageFormatting(cover, runner)
                    : art_cover || getImageFormatting(cover, runner)
                }
                fallback={art_cover}
                className={imgClasses}
                alt={title}
                onError={handleCoverError}
                onFinalError={handleCoverGone}
              />
            )}
            {(justPlayed || runner !== 'nile') && logo && (
              <CachedImage
                alt=""
                src={`${logo}?h=400&resize=1&w=300`}
                className={logoClasses}
              />
            )}
            {haveStatus && (
              <span
                className={classNames('gameListInfo', {
                  active: haveStatus,
                  installed: isInstalled
                })}
              >
                {label}
              </span>
            )}
          </Link>
          <div className="gameCardCaption">
            <span
              className={classNames('gameTitle', {
                active: haveStatus,
                installed: isInstalled
              })}
            >
              <span>{title}</span>
            </span>
            {(itchioBundle || (showItchioStatus && itchioStatusLabel)) && (
              <div className="itchioTags">
                {itchioBundle && (
                  <Badge variant="neutral" className="itchioStatus">
                    {t('itchio.status.bundle', 'Bundle')}
                  </Badge>
                )}
                {showItchioStatus && itchioStatusLabel && (
                  <Badge
                    variant={itchioStatus === 'unowned' ? 'warning' : 'info'}
                    className="itchioStatus"
                  >
                    {itchioStatusLabel}
                  </Badge>
                )}
              </div>
            )}
            <span
              className={classNames('runner', {
                active: haveStatus,
                installed: isInstalled
              })}
            >
              {getStoreName(runner, t2('Other'))}
            </span>
          </div>
          <CloudSyncStatus gameInfo={gameInfo} className="cloud-sync-icon" />
          <>
            <span className="icons">
              {showUpdateButton && (
                <GameActionButton
                  action="update"
                  label={t('button.update')}
                  title={`${t('button.update')} (${title})`}
                  iconOnly
                  onClick={() => handleUpdate()}
                />
              )}
              <SvgButton
                title={`${t('submenu.settings')} (${title})`}
                className="settingsIcon"
                onClick={(event) =>
                  event.currentTarget.dispatchEvent(
                    new MouseEvent('contextmenu', {
                      bubbles: true,
                      clientX: event.clientX,
                      clientY: event.clientY
                    })
                  )
                }
              >
                <Icon glyph={MoreVertical} strokeWidth={2} />
              </SvgButton>
              {renderIcon()}
            </span>
          </>
        </div>
      </ContextMenu>
    </div>
  )

  async function handlePlay(runner: Runner) {
    if (!isInstalled && !isQueued && gameInfo.runner !== 'sideload') {
      return install({
        gameInfo,
        installPath: folder || 'default',
        isInstalling,
        previousProgress,
        progress,
        t,
        showDialogModal
      })
    }

    if (isPlaying || isUpdating) {
      return sendKill(appName, runner)
    }

    if (isQueued) {
      storage.removeItem(appName)
      return window.api.removeFromDMQueue(appName)
    }

    if (isInstalled) {
      setIsLaunching(true)
      const isOffline = connectivity.status !== 'online'
      const notPlayableOffline = isOffline && !gameInfo.canRunOffline
      await launch({
        appName,
        t,
        runner,
        hasUpdate,
        showDialogModal,
        notPlayableOffline
      })
      setIsLaunching(false)
    }
    return
  }
}

export default GameCard
