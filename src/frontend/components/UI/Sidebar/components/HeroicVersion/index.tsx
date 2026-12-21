import React, {
  CSSProperties,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import type { Release } from 'common/types'
import ContextProvider from 'frontend/state/ContextProvider'
import { Icon } from 'frontend/components/UI'
import { ChangelogModal } from '../../../ChangelogModal'
import TourButton from 'frontend/components/Tour/TourButton'
import { SIDEBAR_TOUR_ID } from '../SidebarTour'
import './index.scss'

type HeroicVersionProps = {
  isCollapsed?: boolean
}

const storage = window.localStorage
const lastVersion = storage.getItem('last_version')?.replaceAll('"', '')
const UPDATE_SETTINGS_CHANGED_EVENT = 'heroic-update-settings-changed'

export default React.memo(function HeroicVersion({
  isCollapsed = false
}: HeroicVersionProps) {
  const { t } = useTranslation()
  const [heroicVersion, setHeroicVersion] = useState('')
  const [newReleases, setNewReleases] = useState<Release[]>()
  const [showChangelogModal, setShowChangelogModal] = useState(true)
  const [showChangelogModalOnClick, setShowChangelogModalOnClick] =
    useState(false)
  const [isReleaseListOpen, setIsReleaseListOpen] = useState(false)
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties>()

  const requestIdRef = useRef(0)
  const isMountedRef = useRef(true)
  const collapsedRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const { hideChangelogsOnStartup, lastChangelogShown, setLastChangelogShown } =
    useContext(ContextProvider)

  const loadReleases = useCallback(async () => {
    const requestId = ++requestIdRef.current
    try {
      const releases = await window.api.getLatestReleases()
      if (!isMountedRef.current || requestId !== requestIdRef.current) return
      setNewReleases(releases)
    } catch (error) {
      console.error('Failed to get latest releases:', error)
    }
  }, [])

  useEffect(() => {
    void window.api.getHeroicVersion().then((version) => {
      if (version !== lastVersion) {
        window.api.logInfo('Updated to a new version, cleaaning up the cache.')
        window.api.clearCache(false, true)
      }
      storage.setItem('last_version', JSON.stringify(version))
      setHeroicVersion(version)
    })
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    void loadReleases()

    const handleSettingsChanged = () => {
      void loadReleases()
    }
    window.addEventListener(
      UPDATE_SETTINGS_CHANGED_EVENT,
      handleSettingsChanged
    )

    return () => {
      isMountedRef.current = false
      requestIdRef.current += 1
      window.removeEventListener(
        UPDATE_SETTINGS_CHANGED_EVENT,
        handleSettingsChanged
      )
    }
  }, [loadReleases])

  const newStable = newReleases?.filter((r) => r.type === 'stable')[0]
  const newBeta = newReleases?.filter((r) => r.type === 'beta')[0]
  const shouldShowUpdates = Boolean(newBeta || newStable)

  useEffect(() => {
    if (!isCollapsed || !shouldShowUpdates) {
      setIsReleaseListOpen(false)
    }
  }, [isCollapsed, shouldShowUpdates])

  useEffect(() => {
    if (!isCollapsed || !isReleaseListOpen) return
    const handlePointerDown = (event: Event) => {
      const target = event.target as Node
      if (collapsedRef.current?.contains(target)) {
        return
      }
      setIsReleaseListOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setIsReleaseListOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isCollapsed, isReleaseListOpen])

  const openPopover = () => {
    const trigger = triggerRef.current
    const rect = trigger?.getBoundingClientRect()
    if (rect && (rect.width || rect.height || rect.top || rect.bottom)) {
      const margin = 8
      setPopoverStyle({
        bottom: `${Math.max(margin, window.innerHeight - rect.bottom)}px`,
        maxHeight: `${Math.max(48, rect.bottom - margin)}px`
      })
    }
    setIsReleaseListOpen(true)
  }

  const toggleReleaseList = () => {
    if (isReleaseListOpen) {
      setIsReleaseListOpen(false)
    } else {
      openPopover()
    }
  }

  const openRelease = (
    event: React.MouseEvent<HTMLAnchorElement>,
    release: Release
  ) => {
    event.preventDefault()
    window.api.openExternalUrl(release.html_url)
    if (isCollapsed) {
      setIsReleaseListOpen(false)
    }
  }

  const renderRelease = (release: Release, channel: string) => (
    <li key={release.id}>
      <a
        className="heroicUpdate__release"
        href={release.html_url}
        title={t('info.heroic.openRelease', 'Open {{version}} on GitHub', {
          version: release.tag_name
        })}
        onClick={(event) => openRelease(event, release)}
      >
        <span className="heroicUpdate__channel">{channel}</span>
        <span className="heroicUpdate__tag">{release.tag_name}</span>
      </a>
    </li>
  )

  const updateTitle = t('info.heroic.newReleases', 'Update available!')
  const updateContent = (
    <>
      <div className="heroicUpdate__header">
        <Icon glyph={RefreshCw} size="sm" className="heroicUpdate__icon" />
        <span id="heroic-update-title" className="heroicUpdate__title">
          {updateTitle}
        </span>
      </div>
      <ul className="heroicUpdate__list">
        {newStable &&
          renderRelease(newStable, t('info.heroic.stable', 'Stable'))}
        {newBeta && renderRelease(newBeta, t('info.heroic.beta', 'Beta'))}
      </ul>
    </>
  )

  const version = heroicVersion

  return (
    <div className="heroicVersionContainer">
      {((showChangelogModal &&
        !hideChangelogsOnStartup &&
        heroicVersion !== lastChangelogShown) ||
        showChangelogModalOnClick) && (
        <ChangelogModal
          dimissVersionCheck
          onClose={() => {
            setShowChangelogModal(false)
            setShowChangelogModalOnClick(false)
            setLastChangelogShown(heroicVersion)
          }}
        />
      )}
      {shouldShowUpdates &&
        (isCollapsed ? (
          <div
            className="heroicUpdate heroicUpdate--collapsed"
            ref={collapsedRef}
          >
            <button
              ref={triggerRef}
              type="button"
              className="heroicUpdate__trigger"
              aria-label={updateTitle}
              title={updateTitle}
              aria-expanded={isReleaseListOpen}
              aria-controls="heroic-update-list"
              onClick={toggleReleaseList}
            >
              <Icon glyph={RefreshCw} size="lg" />
            </button>
            {isReleaseListOpen && (
              <div
                id="heroic-update-list"
                className="heroicUpdate__popover"
                style={popoverStyle}
                role="dialog"
                aria-labelledby="heroic-update-title"
              >
                {updateContent}
              </div>
            )}
          </div>
        ) : (
          <section
            className="heroicUpdate"
            aria-labelledby="heroic-update-title"
          >
            {updateContent}
          </section>
        ))}
      <div className="heroicVersionWrapper" data-tour="sidebar-version">
        <span
          className="heroicVersion"
          role="link"
          tabIndex={0}
          title={t(
            'info.heroic.click-to-see-changelog',
            'Click to see changelog'
          )}
          onClick={() => setShowChangelogModalOnClick((current) => !current)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setShowChangelogModalOnClick((current) => !current)
            }
          }}
        >
          <span className="heroicVersion__title">
            <span>{t('info.heroic.version', 'Heroic version')}: </span>
          </span>
          <strong>{version}</strong>
        </span>
        <TourButton tourId={SIDEBAR_TOUR_ID} className="sidebar-tour-button" />
      </div>
    </div>
  )
})
