import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'
import {
  Clock,
  Download,
  ExternalLink,
  MoreVertical,
  RefreshCw,
  Trash2,
  X
} from 'lucide-react'
import {
  Badge,
  CachedImage,
  GameActionButton,
  Icon,
  SvgButton
} from 'frontend/components/UI'
import ContextMenu, {
  type Item
} from 'frontend/screens/Library/components/ContextMenu'
import fallBackImage from 'frontend/assets/heroic_card.jpg'
import type {
  SteamWorkshopAction,
  SteamWorkshopItem,
  SteamWorkshopStatusEntry
} from 'common/types/steam'
import 'frontend/screens/Discounts/components/DiscountCard/index.css'
import './index.css'

import type { WorkshopBusyState } from '../../useWorkshopStatus'

interface Props {
  appId: string
  item: SteamWorkshopItem
  status?: SteamWorkshopStatusEntry
  busy?: WorkshopBusyState
  disabled?: boolean
  onAction: (item: SteamWorkshopItem, action: SteamWorkshopAction) => void
}

const compactNumber = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1
})

const WorkshopCard = ({
  appId,
  item,
  status,
  busy,
  disabled,
  onAction
}: Props) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const installed = !!status?.installed
  const subscribed = !!status?.subscribed
  const hasUpdate = !!status?.updateAvailable
  const locked = disabled || !!busy
  const installing = busy?.action === 'install' || busy?.action === 'subscribe'

  const steamUrl = `https://steamcommunity.com/sharedfiles/filedetails/?id=${item.id}`
  // Heroic's own item page
  const openItem = () => void navigate(`/workshop/${appId}/item/${item.id}`)
  const openOnSteam = () =>
    void navigate(`/store-page?store-url=${encodeURIComponent(steamUrl)}`)

  const busyLabel = (): string => {
    switch (busy?.action) {
      case 'uninstall':
        return t('workshop.busy.uninstall', 'Removing')
      case 'unsubscribe':
        return t('workshop.busy.unsubscribe', 'Unsubscribing')
      default:
        return busy?.percent !== undefined
          ? t('workshop.busy.installPercent', 'Installing {{percent}}%', {
              percent: Math.floor(busy.percent)
            })
          : t('workshop.busy.install', 'Installing')
    }
  }

  const statusBadge = (): JSX.Element | null => {
    if (busy) {
      return (
        <Badge
          variant="success"
          onOverlay
          className={classNames('workshopCard__status', {
            'workshopCard__status--pending': busy.percent === undefined
          })}
        >
          {busyLabel()}
        </Badge>
      )
    }
    if (installed) {
      return (
        <Badge
          variant={hasUpdate ? 'warning' : 'success'}
          onOverlay
          className="workshopCard__status"
        >
          {hasUpdate
            ? t('workshop.badge.update', 'Update')
            : t('workshop.badge.installed', 'Installed')}
        </Badge>
      )
    }
    if (item.isCollection) {
      return (
        <Badge variant="neutral" onOverlay className="workshopCard__status">
          {t('workshop.badge.collection', 'Collection')}
        </Badge>
      )
    }
    return null
  }

  // Same states as the library card
  const actionButton = (): JSX.Element | null => {
    if (busy) return null
    if (!installed) {
      return (
        <GameActionButton
          iconOnly
          action="install"
          variant="primary"
          label={t('workshop.action.install', 'Install')}
          title={`${t('workshop.action.install', 'Install')} (${item.title})`}
          disabled={locked}
          onClick={() => onAction(item, 'subscribe')}
        />
      )
    }
    if (hasUpdate) {
      return (
        <GameActionButton
          iconOnly
          action="update"
          variant="primary"
          className="workshopCard__updateIcon"
          label={t('workshop.action.update', 'Update')}
          title={`${t('workshop.action.update', 'Update')} (${item.title})`}
          disabled={locked}
          onClick={() => onAction(item, 'install')}
        />
      )
    }
    return (
      <GameActionButton
        iconOnly
        action="uninstall"
        variant="danger"
        label={t('workshop.action.uninstall', 'Uninstall')}
        title={`${t('workshop.action.uninstall', 'Uninstall')} (${item.title})`}
        disabled={locked}
        onClick={() => onAction(item, 'uninstall')}
      />
    )
  }

  const menuItems: Item[] = [
    {
      label: t('workshop.action.install', 'Install'),
      onclick: () => onAction(item, 'subscribe'),
      show: !installed && !locked,
      icon: <Icon glyph={Download} size="md" />
    },
    {
      label: t('workshop.action.update', 'Update'),
      onclick: () => onAction(item, 'install'),
      show: installed && hasUpdate && !locked,
      icon: <Icon glyph={RefreshCw} size="md" />
    },
    {
      label: t('workshop.action.openOnSteam', 'Open Workshop page'),
      onclick: openOnSteam,
      show: true,
      icon: <Icon glyph={ExternalLink} size="md" />
    },
    {
      label: t('workshop.action.uninstall', 'Uninstall'),
      onclick: () => onAction(item, 'uninstall'),
      show: installed && !locked,
      tone: 'danger',
      icon: <Icon glyph={Trash2} size="md" />
    },
    {
      label: t('workshop.action.unsubscribe', 'Unsubscribe'),
      onclick: () => onAction(item, 'unsubscribe'),
      show: subscribed && !locked,
      tone: 'danger',
      icon: <Icon glyph={X} size="md" />
    }
  ]

  // Colour fills in as it downloads
  const grayscale = installing ? `${125 - (busy?.percent ?? 0)}%` : '0%'

  const updated = item.timeUpdated
    ? new Date(item.timeUpdated * 1000).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      })
    : undefined
  // Older Aurelia: current subscribers only
  const downloads = item.downloads ?? item.subscriptions

  return (
    <ContextMenu items={menuItems} className="workshopCard__menu">
      <div className="discountCard workshopCard" title={item.title}>
        <div className="discountCard__cover workshopCard__cover">
          <button
            type="button"
            className="workshopCard__coverButton"
            onClick={openItem}
            aria-label={t('workshop.openItem', 'Open {{title}}', {
              title: item.title
            })}
            style={{ '--installing-effect': grayscale } as CSSProperties}
          >
            <CachedImage
              className="discountCard__image workshopCard__image"
              src={item.previewUrl || fallBackImage}
              fallback={fallBackImage}
              alt={item.title}
            />
          </button>

          {item.rating !== undefined && (
            <span
              className="discountCard__score workshopCard__score"
              aria-label={t(
                'discounts.aria.rating',
                'Rating {{rating}} out of 10',
                { rating: item.rating.toFixed(1) }
              )}
              title={t('workshop.votes', '{{count}} votes', {
                count: item.votes ?? 0
              })}
            >
              <span className="discountCard__scoreStar" aria-hidden="true">
                ★
              </span>
              {item.rating.toFixed(1)}
            </span>
          )}
          {statusBadge()}

          <span className="workshopCard__icons">
            <SvgButton
              title={t('workshop.manage', 'Manage ({{title}})', {
                title: item.title
              })}
              className="workshopCard__menuIcon"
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
            {actionButton()}
          </span>
        </div>

        <div className="discountCard__info">
          <span className="discountCard__title">{item.title}</span>
          {item.author && (
            <span className="workshopCard__author" title={item.author}>
              {t('workshop.byAuthor', 'by {{author}}', {
                author: item.author
              })}
            </span>
          )}
          <div className="discountCard__priceRow">
            {downloads !== undefined && downloads > 0 && (
              <span
                className="discountCard__finalPrice workshopCard__stat"
                title={t('workshop.downloads', '{{count}} downloads', {
                  count: downloads
                })}
              >
                <Icon glyph={Download} size="xs" />
                {compactNumber.format(downloads)}
              </span>
            )}
            {updated && (
              <span
                className="workshopCard__meta workshopCard__stat"
                title={t('workshop.updated', 'Updated {{date}}', {
                  date: updated
                })}
              >
                <Icon glyph={Clock} size="xs" />
                {updated}
              </span>
            )}
          </div>
        </div>
      </div>
    </ContextMenu>
  )
}

export default WorkshopCard
