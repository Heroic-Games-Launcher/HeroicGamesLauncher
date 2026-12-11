import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useLocation, useParams } from 'react-router-dom'

import { ToggleSwitch, UpdateComponent } from 'frontend/components/UI'
import WebviewControls from 'frontend/components/UI/WebviewControls'
import ContextProvider from 'frontend/state/ContextProvider'
import {
  isUsingGamepad,
  setGamepadPassthrough,
  setWebviewInputTarget,
  toggleWebviewFocus
} from 'frontend/helpers/gamepad'
import './index.css'
import LoginWarning from '../Login/components/LoginWarning'
import { NileLoginData } from 'common/types/nile'
import { ITCHIO_OAUTH_REDIRECT_URI } from 'common/types/itchio'
import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import { GOG_AFFILIATE_ID } from 'frontend/helpers/gogAffiliate'

const GOG_AFFILIATE_PROMPT_KEY = 'gog-affiliate-prompt-shown'
const HUMBLE_AFFILIATE_PROMPT_KEY = 'humble-affiliate-prompt-shown'

const isCloudflareChallengeUrl = (url: string) => url.includes('__cf_chl_')

const validStoredUrl = (url: string, store: string) => {
  if (isCloudflareChallengeUrl(url)) return false

  switch (store) {
    case 'epic':
      return url.includes('epicgames.com')
    case 'gog':
      return url.includes('gog.com')
    case 'amazon':
      return url.includes('gaming.amazon.com')
    case 'zoom':
      return url.includes('zoom-platform.com')
    case 'itchio':
      return url.includes('itch.io')
    case 'steam':
      return url.includes('steampowered.com')
    case 'humble-bundle':
      return url.includes('humblebundle.com')
    default:
      return false
  }
}

export default function WebView() {
  const { i18n } = useTranslation()
  const { pathname, search } = useLocation()
  const { t } = useTranslation()
  const {
    epic,
    gog,
    amazon,
    zoom,
    itchio,
    humbleBundle,
    connectivity,
    disableGOGAffiliate,
    setDisableGOGAffiliate,
    disableHumbleAffiliate,
    setDisableHumbleAffiliate
  } = useContext(ContextProvider)
  const [loading, setLoading] = useState<{
    refresh: boolean
    message: string
  }>(() => ({
    refresh: true,
    message: t('loading.website', 'Loading website')
  }))
  const [amazonLoginData, setAmazonLoginData] = useState<NileLoginData | null>(
    null
  )
  const [itchioOAuthUrl, setItchioOAuthUrl] = useState('')
  const itchioOAuthHandledRef = useRef(false)
  const [gameInputMode, setGameInputMode] = useState(false)
  const navigate = useNavigate()
  // Keep the webview element in state (via a callback ref) instead of a plain
  // ref so that mounting/remounting it — e.g. when switching stores — triggers
  // a re-render and propagates the live element to children like
  // WebviewControls. A mutable ref wouldn't, leaving them with a stale webview.
  const [webview, setWebview] = useState<Electron.WebviewTag | null>(null)
  const webviewRef = useCallback((node: Electron.WebviewTag | null) => {
    setWebview(node)
  }, [])

  // `store` is set to epic/gog/amazon depending on which storefront we're
  // supposed to show, `runner` is set to a runner if we're supposed to show its
  // login prompt
  const { store, runner } = useParams()

  let lang = i18n.language
  if (i18n.language === 'pt') {
    lang = 'pt-BR'
  }

  const epicLoginUrl = 'https://www.epicgames.com/id/login?responseType=code'

  const epicStore = `https://www.epicgames.com/store/${lang}/`
  const gogStore = disableGOGAffiliate
    ? 'https://www.gog.com'
    : `https://af.gog.com?as=${GOG_AFFILIATE_ID}`
  const amazonStore = `https://gaming.amazon.com`
  const itchioStore = `https://itch.io`
  const zoomStore = `https://www.zoom-platform.com`
  const steamStore = `https://store.steampowered.com/?l=${lang}`
  const humbleBundleStore = disableHumbleAffiliate
    ? 'https://www.humblebundle.com/store'
    : 'https://humblebundleinc.sjv.io/heroic'
  const wikiURL =
    'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/wiki'
  const gogEmbedRegExp = new RegExp('https://embed.gog.com/on_login_success?')
  const gogLoginUrl =
    'https://auth.gog.com/auth?client_id=46899977096215655&redirect_uri=https%3A%2F%2Fembed.gog.com%2Fon_login_success%3Forigin%3Dclient&response_type=code&layout=galaxy'
  const zoomLoginUrl =
    'https://www.zoom-platform.com/login?li=heroic&return_li_token=true'

  const humbleBundleLoginUrl =
    'https://auth.humblebundle.com/self-service/login/browser?return_to=' +
    encodeURIComponent('https://www.humblebundle.com/home/library')

  const trueAsStr = 'true' as unknown as boolean | undefined

  const startUrl = useMemo(() => {
    const urls: { [pathname: string]: string } = {
      '/store/epic': epicStore,
      '/store/gog': gogStore,
      '/store/amazon': amazonStore,
      '/store/itchio': itchioStore,
      '/store/zoom': zoomStore,
      '/store/steam': steamStore,
      '/store/humble-bundle': humbleBundleStore,
      '/wiki': wikiURL,
      '/loginEpic': epicLoginUrl,
      '/loginGOG': gogLoginUrl,
      '/loginweb/legendary': epicLoginUrl,
      '/loginweb/gog': gogLoginUrl,
      '/loginweb/nile': amazonLoginData ? amazonLoginData.url : '',
      '/loginweb/zoom': zoomLoginUrl,
      '/loginweb/itchio': itchioOAuthUrl,
      '/loginweb/humble-bundle': humbleBundleLoginUrl
    }
    let url = urls[pathname]

    if (store) {
      sessionStorage.setItem('last-store', store)
      const lastUrl = sessionStorage.getItem(`last-url-${store}`)
      if (
        lastUrl &&
        validStoredUrl(lastUrl, store) &&
        !(
          store === 'gog' &&
          disableGOGAffiliate &&
          (/^https?:\/\/af\.gog\.com(?=[:/?#]|$)/i.test(lastUrl) ||
            /[?&](?:utm_source=adtraction|as=1838482841)(?:&|#|$)/i.test(
              lastUrl
            ))
        )
      ) {
        url = lastUrl
      }
    }

    if (pathname.match(/store-page/)) {
      const queryParam = new URLSearchParams(search).get('store-url')
      if (queryParam) url = queryParam
    }
    return url
  }, [
    pathname,
    search,
    store,
    disableGOGAffiliate,
    disableHumbleAffiliate,
    humbleBundleStore,
    epicStore,
    gogStore,
    amazonStore,
    itchioStore,
    zoomStore,
    wikiURL,
    epicLoginUrl,
    gogLoginUrl,
    zoomLoginUrl,
    amazonLoginData,
    itchioOAuthUrl
  ])

  const epicUserAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) EpicGamesLauncher'

  const isItchioPage =
    store === 'itchio' ||
    (pathname.includes('store-page') && !!startUrl?.includes('itch.io'))

  useEffect(() => {
    if (pathname !== '/loginweb/nile') return
    console.log('Loading amazon login data')

    setLoading({
      refresh: true,
      message: t('status.preparing_login', 'Preparing Login...')
    })
    amazon
      .getLoginData()
      .then((data) => {
        setAmazonLoginData(data)
        setLoading((previous) => ({ ...previous, refresh: false }))
      })
      .catch((error) => {
        console.error('Could not get Amazon login data:', error)
        setLoading((previous) => ({ ...previous, refresh: false }))
        navigate('/login')
      })
  }, [pathname])

  useEffect(() => {
    if (pathname !== '/loginweb/itchio') return
    console.log('Loading itch.io OAuth URL')

    let cancelled = false
    itchioOAuthHandledRef.current = false
    setItchioOAuthUrl('')
    setLoading({
      refresh: true,
      message: t('status.preparing_login', 'Preparing Login...')
    })

    itchio
      .getOAuthUrl()
      .then((data) => {
        if (cancelled) return
        if (!data.url) {
          setLoading((previous) => ({ ...previous, refresh: false }))
          navigate('/login')
          return
        }
        setItchioOAuthUrl(data.url)
        setLoading((previous) => ({ ...previous, refresh: false }))
      })
      .catch(() => {
        if (cancelled) return
        setLoading((previous) => ({ ...previous, refresh: false }))
        navigate('/login')
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  const handleAmazonLogin = (code: string) => {
    if (!amazonLoginData) {
      console.error('Could not login to Amazon because login data is missing')
      return
    }

    setLoading({
      refresh: true,
      message: t('status.logging', 'Logging in...')
    })
    amazon
      .login({
        client_id: amazonLoginData.client_id,
        code: code,
        code_verifier: amazonLoginData.code_verifier,
        serial: amazonLoginData.serial
      })
      .then(() => {
        handleSuccessfulLogin()
      })
  }

  const handleSuccessfulLogin = () => {
    navigate('/login')
  }

  const handleItchioOAuthCallback = (callbackUrl: string) => {
    if (
      itchioOAuthHandledRef.current ||
      !callbackUrl.startsWith(ITCHIO_OAUTH_REDIRECT_URI)
    ) {
      return
    }

    let parsedUrl: URL
    try {
      parsedUrl = new URL(callbackUrl)
    } catch {
      return
    }

    const code = parsedUrl.searchParams.get('code')
    const state = parsedUrl.searchParams.get('state')
    const error = parsedUrl.searchParams.get('error')

    if (error || !code || !state) {
      itchioOAuthHandledRef.current = true
      console.error(
        `itch.io OAuth callback rejected: ${error ?? 'missing code/state'}`
      )
      setLoading((previous) => ({ ...previous, refresh: false }))
      navigate('/login')
      return
    }

    itchioOAuthHandledRef.current = true
    setLoading({
      refresh: true,
      message: t('status.logging', 'Logging in...')
    })

    itchio
      .loginWithOAuthCode({ code, state })
      .then((status) => {
        if (status === 'done') {
          handleSuccessfulLogin()
        } else {
          setLoading((previous) => ({ ...previous, refresh: false }))
          navigate('/login')
        }
      })
      .catch(() => {
        setLoading((previous) => ({ ...previous, refresh: false }))
        navigate('/login')
      })
  }

  const [webviewPreloadPath, setWebviewPreloadPath] = useState('')
  useEffect(() => {
    const fetchWebviewPreloadPath = async () => {
      const path = await window.api.getWebviewPreloadPath()
      setWebviewPreloadPath(path)
    }

    void fetchWebviewPreloadPath()
  }, [])

  useLayoutEffect(() => {
    if (webview) {
      const loadstop = () => {
        setLoading({ ...loading, refresh: false })

        if (startUrl === epicLoginUrl) {
          webview.setUserAgent(epicUserAgent)
        }

        // Arm gamepad forwarding when the user got here with a controller so
        // the preload's spatial navigation takes effect. We must NOT focus the
        // webview element — that blurs the host and stops its gamepad polling
        // (see the gamepad helper). Mouse users stay in the host so they can
        // still click the sidebar / URL bar; a later mouse→controller hand-off
        // is picked up by the gamepad helper's first-press detection.
        if (gameInputMode) {
          webview.focus()
        } else if (isUsingGamepad()) {
          toggleWebviewFocus(true)
          webview.send('heroic-webview', { type: 'enter' })
        } else if (runner) {
          // Login pages need keyboard input as soon as they load
          webview.focus()
        }
        // Ignore the login handling if not on login page
        if (!runner) {
          return
        } else if (runner === 'gog') {
          const pageUrl = webview.getURL()
          if (pageUrl.match(gogEmbedRegExp)) {
            const parsedURL = new URL(pageUrl)
            const code = parsedURL.searchParams.get('code')
            if (code) {
              setLoading({
                refresh: true,
                message: t('status.logging', 'Logging in...')
              })
              gog.login(code).then(() => handleSuccessfulLogin())
            }
          }
        } else if (runner === 'nile') {
          const pageURL = webview.getURL()
          const parsedURL = new URL(pageURL)
          const code = parsedURL.searchParams.get(
            'openid.oa2.authorization_code'
          )
          if (code) {
            handleAmazonLogin(code)
          }
        } else if (runner == 'legendary') {
          const pageUrl = webview.getURL()
          const parsedUrl = new URL(pageUrl)
          if (parsedUrl.hostname === 'localhost') {
            const code = parsedUrl.searchParams.get('code')
            if (code) {
              setLoading({
                refresh: true,
                message: t('status.logging', 'Logging in...')
              })
              epic.login(code).then(() => handleSuccessfulLogin())
            }
          }
        } else if (runner === 'humble-bundle') {
          // Auth redirects back after login
          const { hostname } = new URL(webview.getURL())
          if (hostname === 'www.humblebundle.com') {
            void humbleBundle.login().then((status) => {
              if (status === 'done') handleSuccessfulLogin()
            })
          }
        }
      }

      const onerror = ({ validatedURL }: Electron.DidFailLoadEvent) => {
        if (validatedURL && validatedURL.match(/track\.adtraction\.com/)) {
          const parsedUrl = new URL(validatedURL)
          const redirectUrl = parsedUrl.searchParams.get('url')
          const url = new URL(redirectUrl || 'https://gog.com')
          // Remove any port definitions
          // Recently GOG made a change where they started to provide a port
          // in a URL that adtraction is supposed to redirect to.
          // This leads to urls like https://gog.com:80
          // That address is unreachable
          //
          // Add a entry below if you notice this line of code and cringe
          // - username - DD/MM/YY
          // - imLinguin - 01/07/24
          url.port = ''
          webview.loadURL(url.toString())
          if (!localStorage.getItem('adtraction-warning')) {
            setShowAdtractionWarning(true)
          }
        }
      }

      webview.addEventListener('dom-ready', loadstop)
      webview.addEventListener('did-fail-load', onerror)
      // if the page title changed it's because the store loaded so there's
      // connectivity, we can update the status without waiting for the checks
      const updateConnectivity = () => {
        if (connectivity.status !== 'online') {
          window.api.setConnectivityOnline()
        }
      }
      webview.addEventListener('page-title-updated', updateConnectivity)

      return () => {
        webview.removeEventListener('dom-ready', loadstop)
        webview.removeEventListener('did-fail-load', onerror)
        webview.removeEventListener('page-title-updated', updateConnectivity)
      }
    }
    return
  }, [webview, amazonLoginData, runner, webviewPreloadPath, gameInputMode])

  useEffect(() => {
    if (webview) {
      const onNavigate = () => {
        if (store) {
          const url = webview.getURL()
          if (validStoredUrl(url, store)) {
            sessionStorage.setItem(`last-url-${store}`, webview.getURL())
          }
        }
      }

      // Guards against processing the same login callback more than once (the
      // callback URL can be observed by several navigation events).
      let loginHandled = false

      // Handles the OAuth/OpenID callback for runners that log in through the
      // embedded webview. The callback URL is read from the navigation event so
      // we capture every query parameter (e.g. Steam's `openid.sig`) *before*
      // the storefront can redirect and strip them, which previously caused the
      // login verification to fail.
      const handleLoginCallback = (pageURL: string) => {
        if (loginHandled || !pageURL) {
          return
        }

        let parsedURL: URL
        try {
          parsedURL = new URL(pageURL)
        } catch {
          return
        }

        if (runner === 'zoom') {
          const token = parsedURL.searchParams.get('li_token')
          if (token) {
            loginHandled = true
            setLoading({
              refresh: true,
              message: t('status.logging', 'Logging in...')
            })
            zoom.login(pageURL).then(() => handleSuccessfulLogin())
          }
        }
      }

      const onLoginStartNavigation = (e: Electron.DidStartNavigationEvent) => {
        if (e.isMainFrame) {
          handleLoginCallback(e.url)
        }
      }

      const onLoginNavigate = () => {
        handleLoginCallback(webview.getURL())
      }

      // this one is needed for gog/amazon
      webview.addEventListener('did-navigate', onNavigate)
      // this one is needed for epic
      webview.addEventListener('did-navigate-in-page', onNavigate)
      // Catch the login callback as early as possible (before any storefront
      // redirect strips the auth query parameters), with `did-navigate` as a
      // fallback for callbacks that only surface once navigation has committed.
      webview.addEventListener('did-start-navigation', onLoginStartNavigation)
      webview.addEventListener('did-navigate', onLoginNavigate)

      return () => {
        webview.removeEventListener('did-navigate', onNavigate)
        webview.removeEventListener('did-navigate-in-page', onNavigate)
        webview.removeEventListener(
          'did-start-navigation',
          onLoginStartNavigation
        )
        webview.removeEventListener('did-navigate', onLoginNavigate)
      }
    }

    return
  }, [webview, store, runner])

  useEffect(() => {
    if (!webview || runner !== 'itchio') return

    const onWillNavigate = (event: Electron.WillNavigateEvent) => {
      handleItchioOAuthCallback(event.url)
    }
    const onDidNavigate = (event: Electron.DidNavigateEvent) => {
      handleItchioOAuthCallback(event.url)
    }
    const onDidNavigateInPage = (event: Electron.DidNavigateInPageEvent) => {
      handleItchioOAuthCallback(event.url)
    }
    const onDidRedirect = (event: Electron.DidRedirectNavigationEvent) => {
      handleItchioOAuthCallback(event.url)
    }
    const onDidFailLoad = (event: Electron.DidFailLoadEvent) => {
      handleItchioOAuthCallback(event.validatedURL)
    }

    webview.addEventListener('will-navigate', onWillNavigate)
    webview.addEventListener('did-navigate', onDidNavigate)
    webview.addEventListener('did-navigate-in-page', onDidNavigateInPage)
    webview.addEventListener('did-redirect-navigation', onDidRedirect)
    webview.addEventListener('did-fail-load', onDidFailLoad)

    return () => {
      webview.removeEventListener('will-navigate', onWillNavigate)
      webview.removeEventListener('did-navigate', onDidNavigate)
      webview.removeEventListener('did-navigate-in-page', onDidNavigateInPage)
      webview.removeEventListener('did-redirect-navigation', onDidRedirect)
      webview.removeEventListener('did-fail-load', onDidFailLoad)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webview, runner])

  useEffect(() => {
    if (runner !== 'itchio') return

    return window.api.onItchioOAuthCallback((_event, url) => {
      handleItchioOAuthCallback(url)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner])

  const [showLoginWarningFor, setShowLoginWarningFor] = useState<
    null | 'epic' | 'gog' | 'amazon' | 'zoom' | 'humble-bundle'
  >(null)

  const [showAdtractionWarning, setShowAdtractionWarning] =
    useState<boolean>(false)

  const [dontShowAdtractionWarning, setDontShowAdtractionWarning] =
    useState<boolean>(false)

  const [showGogAffiliatePrompt, setShowGogAffiliatePrompt] = useState(false)

  useEffect(() => {
    if (pathname !== '/store/gog') return
    if (!disableGOGAffiliate) return
    if (localStorage.getItem(GOG_AFFILIATE_PROMPT_KEY) === 'true') return
    setShowGogAffiliatePrompt(true)
  }, [pathname, disableGOGAffiliate])

  const closeGogAffiliatePrompt = () => {
    localStorage.setItem(GOG_AFFILIATE_PROMPT_KEY, 'true')
    setShowGogAffiliatePrompt(false)
  }

  const setGogAffiliatePreference = (enabled: boolean) => {
    localStorage.setItem(GOG_AFFILIATE_PROMPT_KEY, 'true')
    setDisableGOGAffiliate(!enabled)
    window.api.setSetting({
      appName: 'default',
      key: 'enableGOGAffiliate',
      value: enabled
    })
  }

  const [showHumbleAffiliatePrompt, setShowHumbleAffiliatePrompt] =
    useState(false)

  useEffect(() => {
    if (pathname !== '/store/humble-bundle') return
    if (!disableHumbleAffiliate) return
    if (localStorage.getItem(HUMBLE_AFFILIATE_PROMPT_KEY) === 'true') return
    setShowHumbleAffiliatePrompt(true)
  }, [pathname, disableHumbleAffiliate])

  const closeHumbleAffiliatePrompt = () => {
    localStorage.setItem(HUMBLE_AFFILIATE_PROMPT_KEY, 'true')
    setShowHumbleAffiliatePrompt(false)
  }

  const setHumbleAffiliatePreference = (enabled: boolean) => {
    localStorage.setItem(HUMBLE_AFFILIATE_PROMPT_KEY, 'true')
    setDisableHumbleAffiliate(!enabled)
    window.api.setSetting({
      appName: 'default',
      key: 'enableHumbleAffiliate',
      value: enabled
    })
  }

  useEffect(() => {
    if (
      startUrl.match(/epicgames\.com/) &&
      startUrl.indexOf('/id/login') < 0 &&
      !epic.username
    ) {
      setShowLoginWarningFor('epic')
    } else if (
      startUrl.match(/gog\.com/) &&
      !startUrl.match(/auth\.gog\.com/) &&
      !gog.username
    ) {
      setShowLoginWarningFor('gog')
    } else if (startUrl.match(/gaming\.amazon\.com/) && !amazon.user_id) {
      setShowLoginWarningFor('amazon')
    } else if (startUrl.match(/zoom-platform\.com\/$/) && !zoom.username) {
      setShowLoginWarningFor('zoom')
    } else if (startUrl.startsWith(humbleBundleStore) && !humbleBundle.email) {
      setShowLoginWarningFor('humble-bundle')
    } else {
      setShowLoginWarningFor(null)
    }
  }, [startUrl])

  const onLoginWarningClosed = () => {
    setShowLoginWarningFor(null)
  }

  useEffect(() => {
    setGameInputMode(false)
  }, [store, runner, pathname, search])

  useEffect(() => {
    setGamepadPassthrough(gameInputMode)
    return () => setGamepadPassthrough(false)
  }, [gameInputMode])

  // Register the webview as the gamepad input target while it's mounted so the
  // host's gamepad handler can forward processed inputs to the guest preload
  // (`src/webviewPreload/index.ts`) and trigger host-side actions: focus the
  // webview (arm forwarding), exit back to the sidebar, or focus the URL bar.
  // Arming is explicit (loadstop / first gamepad press); we only listen for
  // `blur` as a best-effort disarm when focus leaves the webview.
  useEffect(() => {
    if (!webview) return

    const onBlur = () => toggleWebviewFocus(false)
    webview.addEventListener('blur', onBlur)

    if (gameInputMode) {
      toggleWebviewFocus(false)
      setWebviewInputTarget(null)
      webview.send('heroic-webview', { type: 'exit' })
      webview.focus()

      return () => {
        webview.removeEventListener('blur', onBlur)
      }
    }

    const focusUrlBar = () => {
      // Exit "webview drives gamepad" mode so the host handles input while
      // the user is in the URL bar.
      toggleWebviewFocus(false)
      const urlInput = document.querySelector<HTMLInputElement>(
        '.WebviewControls__urlInput'
      )
      urlInput?.focus()
      urlInput?.select()
    }

    setWebviewInputTarget({
      send: (cmd) => webview.send('heroic-webview', cmd),
      exit: () => {
        // B leaves the webview: disarm, clear the guest cursor, and drop the
        // user back on the sidebar "Stores" item so they can keep navigating
        // with the controller.
        toggleWebviewFocus(false)
        webview.send('heroic-webview', { type: 'exit' })
        const storesItem = document.querySelector<HTMLElement>(
          '[data-tour="sidebar-stores"]'
        )
        if (storesItem) storesItem.focus()
        else document.body.focus()
      },
      focusUrlBar
    })

    return () => {
      webview.removeEventListener('blur', onBlur)
      setWebviewInputTarget(null)
      toggleWebviewFocus(false)
    }
  }, [webview, gameInputMode])

  // Handle back/forward mouse buttons to navigate inside webview
  useEffect(() => {
    if (!webview) return

    const handleMouseBackForward = (ev: MouseEvent) => {
      // 3 and 4 are the typical `button` value for mouse back/forward buttons on mouseup events
      switch (ev.button) {
        case 3:
          if (webview.canGoBack()) {
            ev.preventDefault()
            webview.goBack()
          }
          break
        case 4:
          if (webview.canGoForward()) {
            ev.preventDefault()
            webview.goForward()
          }
          break
      }
    }

    document.addEventListener('mouseup', handleMouseBackForward)

    return () => {
      document.removeEventListener('mouseup', handleMouseBackForward)
    }
  }, [webview])

  if (!webviewPreloadPath || (runner === 'itchio' && !itchioOAuthUrl)) {
    return <></>
  }

  return (
    <div className="WebView">
      {webview && (
        <WebviewControls
          key={`controls-${store}`}
          webview={webview}
          initURL={startUrl}
          openInBrowser={runner !== 'itchio' && !startUrl.startsWith('login')}
          showInputToggle={isItchioPage}
          gameInputMode={gameInputMode}
          onToggleInput={() => setGameInputMode((enabled) => !enabled)}
        />
      )}
      {loading.refresh && <UpdateComponent message={loading.message} />}
      <webview
        key={
          store === 'gog'
            ? `${store}-${disableGOGAffiliate}`
            : store === 'humble-bundle'
              ? `${store}-${disableHumbleAffiliate}`
              : store
        }
        ref={webviewRef}
        className="WebView__webview"
        partition={`persist:${store ?? (runner === 'legendary' ? 'epic' : runner === 'nile' ? 'amazon' : runner)}`}
        src={startUrl}
        allowpopups={trueAsStr}
        preload={webviewPreloadPath}
      />
      {showLoginWarningFor &&
        !showGogAffiliatePrompt &&
        !showHumbleAffiliatePrompt && (
          <LoginWarning
            warnLoginForStore={showLoginWarningFor}
            onClose={onLoginWarningClosed}
          />
        )}
      {showAdtractionWarning && (
        <Modal
          showCloseButton={true}
          size="sm"
          onClose={() => {
            setShowAdtractionWarning(false)
            if (dontShowAdtractionWarning)
              localStorage.setItem('adtraction-warning', 'true')
          }}
        >
          <ModalHeader>
            {t('adtraction-locked.title', 'Adtraction is blocked')}
          </ModalHeader>
          <ModalContent>
            <p>
              {t(
                'adtraction-locked.description',
                'It seems the track.adtraction.com domain was unable to load or is blocked. With adtraction, any purchase you make in the GOG store supports Heroic financially. Consider removing the block if you wish to contribute.'
              )}
            </p>
            <ToggleSwitch
              htmlId="dont-show-adtraction-warning-checkbox"
              value={dontShowAdtractionWarning}
              handleChange={(e) =>
                setDontShowAdtractionWarning(e.target.checked)
              }
              title={t(
                'adtraction-locked.dont-show-again',
                "Don't show this warning again"
              )}
            />
          </ModalContent>
        </Modal>
      )}
      {showGogAffiliatePrompt && (
        <Modal
          showCloseButton={true}
          size="sm"
          onClose={closeGogAffiliatePrompt}
        >
          <ModalHeader>
            {t(
              'affiliate.gogPrompt.title',
              'Support Heroic with your GOG purchases'
            )}
          </ModalHeader>
          <ModalContent>
            <p>
              {t(
                'affiliate.gogPrompt.description',
                "Heroic can use GOG affiliate links when you visit the GOG store. If you buy something after clicking through from Heroic, GOG shares a small commission with us — at no extra cost to you. We don't see or track which games you buy, or anything else about your purchases: GOG only knows that someone came from Heroic. This is off by default, and you can change it whenever you like in Heroic's advanced settings."
              )}
            </p>
            <ToggleSwitch
              htmlId="enable-gog-affiliate"
              value={!disableGOGAffiliate}
              handleChange={(e) => setGogAffiliatePreference(e.target.checked)}
              title={t('affiliate.gogPrompt.toggle', 'Use GOG affiliate links')}
            />
          </ModalContent>
        </Modal>
      )}
      {showHumbleAffiliatePrompt && (
        <Modal
          showCloseButton={true}
          size="sm"
          onClose={closeHumbleAffiliatePrompt}
        >
          <ModalHeader>
            {t(
              'affiliate.humblePrompt.title',
              'Support Heroic with your Humble purchases'
            )}
          </ModalHeader>
          <ModalContent>
            <p>
              {t(
                'affiliate.humblePrompt.description',
                "Heroic can use Humble Bundle affiliate links when you visit the Humble store. If you buy something after clicking through from Heroic, Humble shares a small commission with us — at no extra cost to you. We don't see or track which games you buy. This is off by default, and you can change it whenever you like in Heroic's advanced settings."
              )}
            </p>
            <ToggleSwitch
              htmlId="enable-humble-affiliate"
              value={!disableHumbleAffiliate}
              handleChange={(e) =>
                setHumbleAffiliatePreference(e.target.checked)
              }
              title={t(
                'affiliate.humblePrompt.toggle',
                'Use Humble Bundle affiliate links'
              )}
            />
          </ModalContent>
        </Modal>
      )}
    </div>
  )
}
