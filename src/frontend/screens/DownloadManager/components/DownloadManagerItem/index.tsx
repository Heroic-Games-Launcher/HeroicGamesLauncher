import './index.css'

import { DragEvent, ReactNode, useContext, useEffect, useState } from 'react'

import { DMQueueElement, DownloadManagerState } from 'common/types'
import {
  ArrowDown,
  ArrowUp,
  CircleCheck,
  CircleX,
  Gamepad2,
  GripVertical,
  Loader,
  Pause,
  Play,
  Trash2,
  X
} from 'lucide-react'
import classNames from 'classnames'
import {
  Badge,
  Button,
  CachedImage,
  Icon,
  ProgressBar,
  StoreBadge,
  PlatformIcon,
  Tooltip
} from 'frontend/components/UI'
import { handleStopInstallation } from 'frontend/helpers/library'
import { getGameInfo, getIntlLocale, getStoreName } from 'frontend/helpers'
import { useTranslation } from 'react-i18next'
import { hasProgress } from 'frontend/hooks/hasProgress'
import { getProgressSummary, rowAmountUnits } from './getProgressSummary'
import { formatSize } from 'common/format'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import { useInstallProgress } from 'frontend/state/InstallProgress'
import ContextProvider from 'frontend/state/ContextProvider'
import { useNavigate } from 'react-router-dom'

type Props = {
  element: DMQueueElement
  current: boolean
  state?: DownloadManagerState
  position?: number
  variant?: 'row' | 'hero'
  /** Leading hero action, e.g. limiter. */
  extraAction?: ReactNode
  handleClearItem?: (appName: string) => void
  showStatusColumn?: boolean
  reorder?: {
    dragging: boolean
    dropSide: 'above' | 'below' | null
    canMoveUp: boolean
    canMoveDown: boolean
    onMove: (direction: 'up' | 'down') => void
    onDragStart: (event: DragEvent<HTMLDivElement>) => void
    onDragEnter: (event: DragEvent<HTMLDivElement>) => void
    onDragOver: (event: DragEvent<HTMLDivElement>) => void
    onDrop: (event: DragEvent<HTMLDivElement>) => void
    onDragEnd: () => void
  }
}

/*
  Keys read from the `translation` namespace through `t2`, listed here so the
  i18n extractor keeps them:
  t('queue.label.downloading', 'Downloading')
  t('queue.label.paused', 'Paused')
  t('queue.label.finished', 'Completed')
  t('download-manager.ETA', 'Estimated time')
  t('download-manager.install-type.install', 'Install')
  t('download-manager.install-type.update', 'Update')
  t('download-manager.queue.move-up', 'Move up')
  t('download-manager.queue.move-down', 'Move down')
*/

const options: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: 'numeric'
}

function convertToTime(time: number, language: string) {
  const date = time ? new Date(time) : new Date()
  const locale = getIntlLocale(language)
  const hour = new Intl.DateTimeFormat(locale, options).format(date)
  return {
    hour,
    date: date.toLocaleDateString(locale),
    fullDate: date.toLocaleString(locale)
  }
}

const DownloadManagerItem = ({
  element,
  current,
  state,
  position,
  variant = 'row',
  extraAction,
  handleClearItem,
  showStatusColumn = false,
  reorder
}: Props) => {
  const {
    amazon,
    epic,
    gog,
    itchio,
    zoom,
    steam,
    humbleBundle,
    showDialogModal
  } = useContext(ContextProvider)
  const { t, i18n } = useTranslation('gamepage')
  const { t: t2 } = useTranslation('translation')
  const isPaused = state && ['idle', 'paused'].includes(state)
  const isHero = variant === 'hero'

  const navigate = useNavigate()

  const library = [
    ...epic.library,
    ...gog.library,
    ...amazon.library,
    ...itchio.library,
    ...zoom.library,
    ...steam.library,
    ...humbleBundle.library
  ]

  const { params, addToQueueTime, endTime, type, startTime } = element
  const {
    appName,
    runner,
    path,
    gameInfo: DmGameInfo,
    size,
    sizeBytes,
    platformToInstall
  } = params

  const [gameInfo, setGameInfo] = useState(DmGameInfo)

  useEffect(() => {
    const getNewInfo = async () => {
      const newInfo = await getGameInfo(appName, runner)
      if (newInfo && newInfo.runner !== 'sideload') {
        setGameInfo(newInfo)
      }
    }
    getNewInfo()
  }, [element])

  const {
    art_cover,
    art_square,
    install: { is_dlc }
  } = gameInfo || {}

  const [progress] = hasProgress(appName, runner)
  const liveProgress = useInstallProgress(
    (state) => state[`${appName}_${runner}`]
  )
  const { status } = element
  const finished = status === 'done'
  const canceled = status === 'error' || (status === 'abort' && !current)
  // Paused game waiting in the queue.
  const waitingPaused = !current && Boolean(element.pausedAt) && !status

  const stopInstallation = async () => {
    if (!gameInfo) {
      return
    }
    const folder_name = gameInfo.folder_name
    if (!folder_name) return

    return handleStopInstallation(
      appName,
      path,
      t,
      progress,
      runner,
      showDialogModal,
      waitingPaused
    )
  }

  const goToGamePage = () => {
    if (is_dlc) {
      return
    }
    return navigate(`/gamepage/${runner}/${appName}`, {
      state: { fromDM: true, gameInfo: gameInfo }
    })
  }

  // using one element for the different states so it doesn't
  // lose focus from the button when using a game controller
  const handleMainActionClick = () => {
    if (finished) {
      return goToGamePage()
    } else if (canceled && handleClearItem) {
      handleClearItem(appName)
    }

    if (current || waitingPaused) stopInstallation()
    else window.api.removeFromDMQueue(appName)
  }

  // using one element for the different states so it doesn't
  // lose focus from the button when using a game controller
  const handleSecondaryActionClick = () => {
    if (isPaused) {
      window.api.resumeCurrentDownload()
    } else if (state === 'running') {
      window.api.pauseCurrentDownload()
    }
  }

  const mainActionIcon = () => {
    if (finished) {
      return <Icon glyph={Play} size="lg" />
    }

    if (canceled) {
      return <Icon glyph={Trash2} size="lg" />
    }

    return <Icon glyph={X} size="lg" />
  }

  const mainActionVariant = () => {
    if (finished) {
      return 'secondary'
    }

    return current || waitingPaused ? 'dangerSubtle' : 'ghost'
  }

  const secondaryActionIcon = () => {
    if (isPaused) {
      return <Icon glyph={Play} size="lg" />
    }

    return <Icon glyph={Pause} size="lg" />
  }

  const getTime = () => {
    if (finished) {
      return convertToTime(endTime, i18n.language)
    }
    if (current) {
      return convertToTime(startTime, i18n.language)
    }
    return convertToTime(addToQueueTime, i18n.language)
  }

  const mainIconTitle = () => {
    const { status } = element
    if (status === 'done' || status === 'error') {
      return t('Open')
    }

    return current || waitingPaused
      ? t('button.cancel', 'Cancel')
      : t('queue.label.remove', 'Remove from Downloads')
  }

  const secondaryIconTitle = () => {
    if (isPaused) {
      return t('queue.label.resume', 'Resume download')
    }

    return t('queue.label.pause', 'Pause download')
  }

  const statusBadge = () => {
    if (isHero) {
      if (isPreparing) {
        return (
          <Badge variant="warning" glyph={Loader}>
            {t2('queue.label.preparing', 'Preparing')}
          </Badge>
        )
      }
      return isPaused ? (
        <Badge variant="warning" glyph={Pause}>
          {t2('queue.label.paused', 'Paused')}
        </Badge>
      ) : null
    }

    if (finished) {
      return (
        <Badge variant="success" glyph={CircleCheck}>
          {type === 'update'
            ? t2('queue.label.updated', 'Updated')
            : t2('queue.label.downloaded', 'Downloaded')}
        </Badge>
      )
    }

    if (status === 'error') {
      return (
        <Badge variant="error" glyph={CircleX}>
          {t2('queue.label.failed', 'Failed')}
        </Badge>
      )
    }

    if (canceled) {
      return (
        <Badge variant="error" glyph={CircleX}>
          {t('queue.label.canceled', 'Canceled')}
        </Badge>
      )
    }

    if (waitingPaused) {
      return (
        <Badge variant="warning" glyph={Pause}>
          {t2('queue.label.paused', 'Paused')}
        </Badge>
      )
    }

    return null
  }

  const currentApp = library.find(
    (val) => val.app_name === appName && val.runner === runner
  )

  // sideloaded games are not part of the store libraries, so fall back to the
  // information the queue element was created with
  const title = currentApp?.title || gameInfo?.title || DmGameInfo?.title

  if (!title) {
    return null
  }

  const cover = isHero ? art_square || art_cover : art_cover || art_square

  const translatedTypes = {
    install: t2('download-manager.install-type.install', 'Install'),
    update: t2('download-manager.install-type.update', 'Update')
  }

  const { fullDate, hour, date } = getTime()
  const platform = platformToInstall === 'osx' ? 'Mac' : platformToInstall
  const storeName = getStoreName(runner, t2('Other'))
  const units = useDisplayUnits((state) => state.units)
  const hasNumericSize = sizeBytes !== undefined
  const sizeText = hasNumericSize
    ? formatSize(sizeBytes, units)
    : size || formatSize(undefined, units)
  // Legacy rows keep the old preformatted total, so their amount must stay in
  // the same (binary) family instead of following the setting.
  const amountUnits = rowAmountUnits(hasNumericSize, units)
  const details = isHero
    ? `${date} ${hour}`
    : [sizeText, platform].filter(Boolean).join(' · ')

  const hasStarted =
    Boolean(liveProgress?.downSpeed) || Boolean(liveProgress?.percent)
  const isPreparing =
    current && !isPaused && !finished && !canceled && !hasStarted

  const progressSummary = [sizeText, getProgressSummary(progress, amountUnits)]
    .filter(Boolean)
    .join(' ')

  const actionButtons = (
    <span className="DownloadItem__actions">
      {reorder && (
        <span className="DownloadItem__reorder">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => reorder.canMoveUp && reorder.onMove('up')}
            aria-disabled={!reorder.canMoveUp}
            className="DownloadItem__reorderButton"
            aria-label={t2('download-manager.queue.move-up', 'Move up')}
            icon={<Icon glyph={ArrowUp} size="md" />}
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => reorder.canMoveDown && reorder.onMove('down')}
            aria-disabled={!reorder.canMoveDown}
            className="DownloadItem__reorderButton"
            aria-label={t2('download-manager.queue.move-down', 'Move down')}
            icon={<Icon glyph={ArrowDown} size="md" />}
          />
        </span>
      )}
      {current && (
        <Tooltip content={secondaryIconTitle()}>
          <Button
            variant="ghost"
            size={isHero ? 'md' : 'sm'}
            onClick={handleSecondaryActionClick}
            aria-label={secondaryIconTitle()}
            icon={secondaryActionIcon()}
          >
            {isHero ? secondaryIconTitle() : undefined}
          </Button>
        </Tooltip>
      )}
      {finished && is_dlc ? (
        <span className="DownloadItem__noAction">—</span>
      ) : (
        <Tooltip content={mainIconTitle()}>
          <Button
            variant={mainActionVariant()}
            size={isHero ? 'md' : 'sm'}
            onClick={handleMainActionClick}
            aria-label={mainIconTitle()}
            icon={mainActionIcon()}
          >
            {isHero
              ? current && !finished
                ? t2('common.cancel', 'Cancel')
                : mainIconTitle()
              : undefined}
          </Button>
        </Tooltip>
      )}
      {isHero && extraAction}
    </span>
  )

  return (
    <div
      className={classNames('DownloadItem', `DownloadItem--${variant}`, {
        'DownloadItem--canceled': canceled,
        'DownloadItem--dragging': reorder?.dragging,
        'DownloadItem--dropAbove': reorder?.dropSide === 'above',
        'DownloadItem--dropBelow': reorder?.dropSide === 'below'
      })}
      {...(reorder && {
        draggable: true,
        onDragStart: reorder.onDragStart,
        onDragEnter: reorder.onDragEnter,
        onDragOver: reorder.onDragOver,
        onDrop: reorder.onDrop,
        onDragEnd: reorder.onDragEnd
      })}
    >
      <div className="DownloadItem__game">
        {reorder && (
          <span className="DownloadItem__grip" aria-hidden="true">
            <Icon glyph={GripVertical} size="sm" />
          </span>
        )}
        {position !== undefined && (
          <span className="DownloadItem__position">{position}</span>
        )}
        <span
          role={is_dlc ? undefined : 'button'}
          tabIndex={is_dlc ? undefined : 0}
          onClick={() => goToGamePage()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              goToGamePage()
            }
          }}
          className={classNames('DownloadItem__cover', {
            'DownloadItem__cover--static': is_dlc
          })}
          title={title}
        >
          {cover ? (
            <CachedImage src={cover} alt={title} />
          ) : (
            <Icon glyph={Gamepad2} size="lg" />
          )}
          {isHero && (
            <StoreBadge
              runner={runner}
              title={storeName}
              className="DownloadItem__coverStore"
            />
          )}
        </span>
        <div className="DownloadItem__text">
          <div className="DownloadItem__titleRow">
            <span
              role={is_dlc ? undefined : 'button'}
              tabIndex={is_dlc ? undefined : 0}
              onClick={() => goToGamePage()}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  goToGamePage()
                }
              }}
              className={classNames('DownloadItem__title', {
                'DownloadItem__title--static': is_dlc
              })}
            >
              {title}
            </span>
            {isHero && platformToInstall && (
              <PlatformIcon platform={platformToInstall} />
            )}
            {!isHero && !showStatusColumn && statusBadge()}
          </div>
          <span className="DownloadItem__details" title={path}>
            {details}
          </span>
          {isHero && statusBadge()}
          {isHero && (
            <div className="DownloadItem__progress">
              <span className="DownloadItem__progressSummary">
                {isPreparing
                  ? `${t2('queue.label.preparing', 'Preparing')}…`
                  : progressSummary}
              </span>
              <ProgressBar
                size="md"
                tone={isPreparing || isPaused ? 'warning' : 'success'}
                value={isPreparing ? undefined : progress.percent}
                label={t2('queue.label.downloading', 'Downloading')}
              />
            </div>
          )}
          {isHero && actionButtons}
        </div>
      </div>

      {showStatusColumn && (
        <span className="DownloadItem__status">{statusBadge()}</span>
      )}

      {!isHero && (
        <span className="DownloadItem__type">
          <Badge variant="neutral">{translatedTypes[type]}</Badge>
        </span>
      )}

      {!isHero && (
        <span className="DownloadItem__store">
          <StoreBadge runner={runner} title={storeName} />
        </span>
      )}

      {!isHero && (
        <span className="DownloadItem__time" title={fullDate}>
          <span className="DownloadItem__date">{date}</span>
          <span className="DownloadItem__hour">{hour}</span>
        </span>
      )}

      {!isHero && actionButtons}
    </div>
  )
}

export default DownloadManagerItem
