import React, { useContext, useEffect, useState } from 'react'
import './index.scss'
import { useTranslation } from 'react-i18next'

import { Alert, Button, UpdateComponent } from '../../components/UI'
import StoreCard from './components/StoreCard'
import SIDLogin from './components/SIDLogin'
import ItchioLogin from './components/ItchioLogin'
import SteamLogin from './components/SteamLogin'
import ContextProvider from '../../state/ContextProvider'
import { useAwaited } from '../../hooks/useAwaited'
import { hasHelp } from 'frontend/hooks/hasHelp'
import useSetting from 'frontend/hooks/useSetting'

export const epicLoginPath = '/loginweb/legendary'
export const gogLoginPath = '/loginweb/gog'
export const humbleBundleLoginPath = '/loginweb/humble-bundle'
export const amazonLoginPath = '/loginweb/nile'
export const zoomLoginPath = '/loginweb/zoom'
export const itchioLoginPath = '/loginweb/itchio'

export default React.memo(function NewLogin() {
  const {
    epic,
    gog,
    amazon,
    zoom,
    itchio,
    steam,
    humbleBundle,
    disableGOGAffiliate,
    setDisableGOGAffiliate,
    showDialogModal
  } = useContext(ContextProvider)
  const { t } = useTranslation()

  const [, setEnableGOGAffiliate] = useSetting('enableGOGAffiliate', false)

  const handleActivateGOGAffiliate = () => {
    showDialogModal({
      title: t(
        'login.gog_affiliate.confirm.title',
        'Enable GOG affiliate links?'
      ),
      message: t(
        'login.gog_affiliate.confirm.message',
        'Heroic will use affiliate links when you buy games from GOG, which helps fund development at no extra cost to you. You can turn this off anytime in the advanced settings.'
      ),
      buttons: [
        {
          text: t('box.yes', 'Yes'),
          onClick: () => {
            setEnableGOGAffiliate(true)
            setDisableGOGAffiliate(false)
          }
        },
        { text: t('box.no', 'No') }
      ],
      type: 'MESSAGE'
    })
  }

  hasHelp(
    'login',
    t('help.title.login', 'Login'),
    <p>{t('help.content.login', 'Log in into the different stores.')}</p>
  )

  const [loading, setLoading] = useState(true)
  const [showSidLogin, setShowSidLogin] = useState(false)
  const [showItchioLogin, setShowItchioLogin] = useState(false)
  const [showSteamLogin, setShowSteamLogin] = useState(false)
  const [isEpicLoggedIn, setIsEpicLoggedIn] = useState(Boolean(epic.username))
  const [isGogLoggedIn, setIsGogLoggedIn] = useState(Boolean(gog.username))
  const [isAmazonLoggedIn, setIsAmazonLoggedIn] = useState(
    Boolean(amazon.user_id)
  )
  const [isZoomLoggedIn, setIsZoomLoggedIn] = useState(Boolean(zoom.username))
  const [isItchioLoggedIn, setIsItchioLoggedIn] = useState(
    Boolean(itchio.username)
  )
  const [isSteamLoggedIn, setIsSteamLoggedIn] = useState(
    Boolean(steam.users?.[0])
  )

  const steamUser = steam.users[0]
  const [isHumbleBundleLoggedIn, setIsHumbleBundleLoggedIn] = useState(
    Boolean(humbleBundle.email)
  )

  const systemInfo = useAwaited(window.api.systemInfo.get)

  let oldMac = false
  let oldMacMessage = ''
  if (systemInfo?.OS.platform === 'darwin') {
    const version = parseInt(systemInfo.OS.version.split('.')[0])
    if (version < 12) {
      oldMac = true
      oldMacMessage = t(
        'login.old-mac',
        'Your macOS version is {{version}}. macOS 12 or newer is required to log in.',
        { version: systemInfo.OS.version }
      )
    }
  }

  useEffect(() => {
    setLoading(false)
  }, [epic, gog])

  useEffect(() => {
    setIsEpicLoggedIn(Boolean(epic.username))
    setIsGogLoggedIn(Boolean(gog.username))
    setIsAmazonLoggedIn(Boolean(amazon.user_id))
    setIsZoomLoggedIn(Boolean(zoom.username))
    setIsItchioLoggedIn(Boolean(itchio.username))
    setIsSteamLoggedIn(Boolean(steam.users?.[0]))
    setIsHumbleBundleLoggedIn(Boolean(humbleBundle.email))
  }, [
    epic.username,
    gog.username,
    amazon.user_id,
    zoom.username,
    itchio.username,
    steam.users,
    humbleBundle.email
  ])

  if (loading) {
    return <UpdateComponent />
  }

  return (
    <div className="storesPage">
      {showSidLogin && (
        <SIDLogin
          backdropClick={() => {
            setShowSidLogin(false)
          }}
        />
      )}
      {showItchioLogin && (
        <ItchioLogin
          backdropClick={() => {
            setShowItchioLogin(false)
          }}
        />
      )}
      {showSteamLogin && (
        <SteamLogin
          backdropClick={() => {
            setShowSteamLogin(false)
          }}
        />
      )}

      <header className="storesPage__hero">
        <h1 className="storesPage__title">{t('stores', 'Stores')}</h1>
        <p className="storesPage__subtitle">
          {t(
            'login.message',
            'Log in to any store where you have an active account to see all your games in your Library. You can be logged in to all of them at the same time.'
          )}
        </p>
      </header>

      {oldMac && <p className="disabledMessage">{oldMacMessage}</p>}

      <div className="storeCardGrid">
        <StoreCard
          storeKey="gog"
          runner="gog"
          title={t('login.title_gog', 'GOG')}
          description={t(
            'login.description_gog',
            'Buy and play DRM free games from GOG.com.'
          )}
          isLoggedIn={isGogLoggedIn}
          user={gog.username}
          loginUrl={gogLoginPath}
          storeRoute="/store/gog"
          logout={gog.logout}
          notice={
            disableGOGAffiliate ? (
              <Alert
                variant="neutral"
                actionsPlacement="block"
                actions={
                  <Button
                    variant="link"
                    size="sm"
                    onClick={handleActivateGOGAffiliate}
                  >
                    {t('login.gog_affiliate.activate', 'Activate now')}
                  </Button>
                }
              >
                {t(
                  'login.gog_support',
                  'Enable GOG affiliate links to help support Heroic.'
                )}
              </Alert>
            ) : undefined
          }
          disabled={oldMac}
        />
        <StoreCard
          storeKey="epic"
          runner="legendary"
          title={t('login.title_epic', 'Epic Games')}
          description={t(
            'login.description_epic',
            'Buy and play games from the Epic Games Store.'
          )}
          isLoggedIn={isEpicLoggedIn}
          user={epic.username}
          loginUrl={epicLoginPath}
          storeRoute="/store/epic"
          logout={epic.logout}
          alternativeLoginAction={() => setShowSidLogin(true)}
          disabled={oldMac}
        />
        {steam.enabled && (
          <StoreCard
            storeKey="steam"
            runner="steam"
            title={t('login.title_steam', 'Steam')}
            description={t(
              'login.description_steam',
              'Buy and play games from Steam.'
            )}
            isLoggedIn={isSteamLoggedIn}
            user={steamUser?.username || 'Unknown'}
            storeRoute="/store/steam"
            logout={
              steamUser
                ? () => steam.logoutUser(steamUser.steamId)
                : steam.logout
            }
            loginAction={() => setShowSteamLogin(true)}
            disabled={oldMac}
          />
        )}
        <StoreCard
          storeKey="itchio"
          runner="itchio"
          title={t('login.title_itchio', 'itch.io')}
          description={t(
            'login.description_itchio',
            'Discover and play indie games from itch.io.'
          )}
          isLoggedIn={isItchioLoggedIn}
          user={itchio.username || 'Unknown'}
          loginUrl={itchioLoginPath}
          storeRoute="/store/itchio"
          logout={itchio.logout}
          alternativeLoginAction={() => setShowItchioLogin(true)}
          disabled={oldMac}
        />
        <StoreCard
          storeKey="nile"
          runner="nile"
          title={t('login.title_amazon', 'Amazon Games')}
          description={t(
            'login.description_amazon',
            'Claim and play games with Amazon Prime Gaming.'
          )}
          isLoggedIn={isAmazonLoggedIn}
          user={amazon.username || 'Unknown'}
          loginUrl={amazonLoginPath}
          storeRoute="/store/amazon"
          logout={amazon.logout}
          disabled={oldMac}
        />
        {zoom.enabled && (
          <StoreCard
            storeKey="zoom"
            runner="zoom"
            title={t('login.title_zoom', 'Zoom Platform')}
            description={t(
              'login.description_zoom',
              'Buy and play DRM free games from Zoom Platform.'
            )}
            isLoggedIn={isZoomLoggedIn}
            user={zoom.username}
            loginUrl={zoomLoginPath}
            storeRoute="/store/zoom"
            logout={zoom.logout}
            disabled={oldMac}
          />
        )}
        <StoreCard
          storeKey="humble-bundle"
          runner="humble-bundle"
          title={t('login.title_humble_bundle', 'Humble Bundle')}
          description={t(
            'login.description_humble_bundle',
            'Play games from your Humble Bundle library.'
          )}
          isLoggedIn={isHumbleBundleLoggedIn}
          user={humbleBundle.email}
          loginUrl={humbleBundleLoginPath}
          storeRoute="/store/humble-bundle"
          logout={humbleBundle.logout}
          disabled={oldMac}
        />
      </div>
    </div>
  )
})
