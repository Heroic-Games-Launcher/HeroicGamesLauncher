import React, { useContext } from 'react'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router-dom'
import { ExternalLink, Package, ShoppingCart } from 'lucide-react'
import { size } from 'frontend/helpers'
import { isGogStoreLink, withGogAffiliate } from 'frontend/helpers/gogAffiliate'
import ContextProvider from 'frontend/state/ContextProvider'
import Badge from '../../Badge'
import CachedImage from '../../CachedImage'
import SettingRow from '../../SettingRow'
import type { DLCListItem } from '../types'
import '../../Button/index.css'
import '../../ToggleSwitch/index.css'

interface Props {
  item: DLCListItem
  htmlId: string
  showImage: boolean
  onToggle: (item: DLCListItem) => void
  onStoreOpen?: () => void
}

const storePageRoute = (storeUrl: string, gogAffiliate: boolean) => {
  // Opted in: tag GOG links
  const target =
    gogAffiliate && isGogStoreLink(storeUrl)
      ? withGogAffiliate(storeUrl)
      : storeUrl
  return `/store-page?store-url=${encodeURIComponent(target)}`
}

const DLC = ({ item, htmlId, showImage, onToggle, onStoreOpen }: Props) => {
  const { t } = useTranslation()
  const { disableGOGAffiliate } = useContext(ContextProvider)

  let meta: string | undefined = item.note
  if (!meta && item.sizeLoading) {
    meta = t('label.loading', 'Loading')
  } else if (!meta && item.size !== undefined) {
    meta = size(item.size)
  }

  const storeLabel = item.storeLabel ?? t('dlc.openStore', 'Open store page')
  // Not owned: never toggleable
  const disabled = item.disabled || item.notOwned
  const description = item.notOwned ? (
    <Badge variant="error">{item.note ?? t('dlc.notOwned', 'Not owned')}</Badge>
  ) : (
    meta
  )

  return (
    <li className="DLCList__item">
      {showImage && (
        <span className="DLCList__image" aria-hidden="true">
          {item.imageUrl ? (
            <CachedImage
              src={item.imageUrl}
              fallback={item.imageFallbackUrl}
              alt=""
            />
          ) : (
            <Package />
          )}
        </span>
      )}
      <SettingRow
        label={item.title}
        description={description}
        htmlFor={htmlId}
        className={classNames('ToggleSwitch', 'DLCList__row', {
          'ToggleSwitch--disabled': disabled
        })}
      >
        {item.storeUrl && (
          <NavLink
            className="Button Button--ghost Button--sm DLCList__store"
            to={storePageRoute(item.storeUrl, !disableGOGAffiliate)}
            onClick={onStoreOpen}
            title={storeLabel}
            aria-label={`${storeLabel} (${item.title})`}
          >
            {item.notOwned ? <ShoppingCart /> : <ExternalLink />}
            <span className="Button__label">
              {item.notOwned
                ? t('dlc.buy', 'Buy')
                : t('dlc.openLink', 'Open link')}
            </span>
          </NavLink>
        )}
        <input
          id={htmlId}
          type="checkbox"
          className="ToggleSwitch__input hiddenCheckbox"
          checked={item.checked}
          disabled={disabled}
          onChange={() => onToggle(item)}
          aria-label={item.title}
        />
        <label className="ToggleSwitch__track" htmlFor={htmlId} tabIndex={-1}>
          <span className="ToggleSwitch__thumb" />
        </label>
      </SettingRow>
    </li>
  )
}

export default React.memo(DLC)
