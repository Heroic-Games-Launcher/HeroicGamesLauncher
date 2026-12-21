import './index.scss'

import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { AppWindow, CircleCheck, Image as ImageIcon, Play } from 'lucide-react'
import {
  Alert,
  Button,
  Icon,
  PathSelectionBox,
  PlatformIcon,
  SettingRow,
  SettingsCard,
  TextInputField,
  ToggleSwitch
} from 'frontend/components/UI'
import ArtworkFields from 'frontend/components/Sideload/ArtworkFields'
import ProtonShortcuts from 'frontend/components/Sideload/ProtonShortcuts'
import SettingsContext from '../../SettingsContext'
import useSetting from 'frontend/hooks/useSetting'
import ContextProvider from 'frontend/state/ContextProvider'
import useGlobalState from 'frontend/state/GlobalStateV2'
import { GameInfo } from 'common/types'
import fallbackImage from 'frontend/assets/heroic_card.jpg'
import { removeSpecialcharacters } from 'frontend/helpers'
import {
  getPathDirectory,
  getSideloadFileFilters,
  isValidBrowserUrl,
  normalizeBrowserUrl
} from 'frontend/helpers/sideload'
import { defaultWineVersion } from '../../util'
import type { ParsedProtonShorctut } from 'common/types/proton_shorctuts'

type Draft = {
  title: string
  imageUrl: string
  heroUrl: string
  executable: string
  browserUrl: string
  customUserAgent: string
  launchFullScreen: boolean
}

type Status = 'idle' | 'saved'

type Props = {
  onDirtyChange?: (dirty: boolean) => void
  onTitleSaved?: (title: string) => void
}

function draftFromGameInfo(gameInfo: GameInfo): Draft {
  const { art_cover, art_square, install, title } = gameInfo
  return {
    title: title ?? '',
    imageUrl: art_square || '',
    heroUrl: art_cover && art_cover !== art_square ? art_cover || '' : '',
    executable: install?.executable || '',
    browserUrl: gameInfo.browserUrl || '',
    customUserAgent: gameInfo.customUserAgent || '',
    launchFullScreen: gameInfo.launchFullScreen ?? false
  }
}

function getPlatformName(platform: string | undefined): string {
  const key = (platform ?? '').toLowerCase()
  if (key === 'windows' || key === 'win32') return 'Windows'
  if (key === 'linux') return 'Linux'
  if (key === 'mac' || key === 'osx' || key === 'macos') return 'macOS'
  if (key === 'browser') return 'Browser'
  return platform ?? ''
}

function SideloadAppEditorContent({
  gameInfo,
  onDirtyChange,
  onTitleSaved
}: Props & { gameInfo: GameInfo }) {
  const { t } = useTranslation()
  const { t: tGame } = useTranslation('gamepage')
  const navigate = useNavigate()
  const { refreshLibrary, showDialogModal } = useContext(ContextProvider)
  const { closeSettingsModal } = useGlobalState.keys('closeSettingsModal')

  const [wineVersion] = useSetting('wineVersion', defaultWineVersion)
  const [winePrefix] = useSetting('winePrefix', '')
  const [targetExe, setTargetExe] = useSetting('targetExe', '')

  const [baseline, setBaseline] = useState<Draft>(() =>
    draftFromGameInfo(gameInfo)
  )
  const [draft, setDraft] = useState<Draft>(() => draftFromGameInfo(gameInfo))
  const [status, setStatus] = useState<Status>('idle')
  const [saving, setSaving] = useState(false)
  const [hasSgdbKey, setHasSgdbKey] = useState(false)
  const [protonShortcuts, setProtonShortcuts] = useState<
    ParsedProtonShorctut[]
  >([])
  const [shortcutsLoaded, setShortcutsLoaded] = useState(false)
  const [artworkKey, setArtworkKey] = useState(0)
  const [focusAfterSave, setFocusAfterSave] = useState(false)
  const savingRef = useRef(false)

  const isBrowser = gameInfo.install.platform === 'Browser'
  const installPlatform = gameInfo.install.platform
  const launchUrl = gameInfo.launchUrl?.trim() ?? ''
  const hasLaunchUrl = Boolean(launchUrl)
  const showDetectedSoftware =
    window.platform === 'linux' && installPlatform === 'Windows'
  const platformName = getPlatformName(installPlatform)

  const isDirty = useMemo(
    () =>
      draft.title !== baseline.title ||
      draft.imageUrl !== baseline.imageUrl ||
      draft.heroUrl !== baseline.heroUrl ||
      draft.executable !== baseline.executable ||
      draft.browserUrl !== baseline.browserUrl ||
      draft.customUserAgent !== baseline.customUserAgent ||
      draft.launchFullScreen !== baseline.launchFullScreen,
    [draft, baseline]
  )

  const titleError = draft.title.trim() === ''
  const executableError =
    !isBrowser && !hasLaunchUrl && draft.executable.trim() === ''
  const browserUrlError = isBrowser && !isValidBrowserUrl(draft.browserUrl)
  const isValid = !titleError && !executableError && !browserUrlError
  const canSave = isDirty && isValid && !saving

  useEffect(() => {
    let active = true
    window.api.steamgriddb
      .hasApiKey()
      .then((hasKey) => {
        if (active) setHasSgdbKey(hasKey)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!showDetectedSoftware) return
    let active = true
    if (wineVersion?.type !== 'proton') {
      setProtonShortcuts([])
      setShortcutsLoaded(true)
      return
    }
    setShortcutsLoaded(false)
    window.api
      .getProtonShortcuts(winePrefix)
      .then((shortcuts) => {
        if (!active) return
        setProtonShortcuts(Array.isArray(shortcuts) ? shortcuts : [])
        setShortcutsLoaded(true)
      })
      .catch(() => {
        if (!active) return
        setProtonShortcuts([])
        setShortcutsLoaded(true)
      })
    return () => {
      active = false
    }
  }, [showDetectedSoftware, wineVersion?.type, winePrefix])

  useEffect(() => {
    if (isDirty && status === 'saved') setStatus('idle')
  }, [isDirty, status])

  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])

  useEffect(() => {
    return () => {
      onDirtyChange?.(false)
    }
  }, [onDirtyChange])

  useEffect(() => {
    if (!focusAfterSave) return
    document.getElementById('sideload-title')?.focus()
    setFocusAfterSave(false)
  }, [focusAfterSave])

  const updateDraft = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }))
  }

  const handleDiscard = () => {
    setDraft({ ...baseline })
    setStatus('idle')
    setArtworkKey((key) => key + 1)
  }

  const handleSave = () => {
    if (savingRef.current || !isDirty || !isValid) return
    savingRef.current = true
    setSaving(true)
    try {
      const savedDraft: Draft = {
        ...draft,
        title: draft.title.trim(),
        ...(isBrowser
          ? { browserUrl: normalizeBrowserUrl(draft.browserUrl) }
          : {})
      }
      const payload: GameInfo = {
        ...gameInfo,
        title: savedDraft.title,
        art_cover: savedDraft.heroUrl || savedDraft.imageUrl || fallbackImage,
        art_square: savedDraft.imageUrl || savedDraft.heroUrl || fallbackImage,
        ...(isBrowser
          ? {
              browserUrl: savedDraft.browserUrl,
              customUserAgent: savedDraft.customUserAgent,
              launchFullScreen: savedDraft.launchFullScreen
            }
          : {
              install: {
                ...gameInfo.install,
                executable: savedDraft.executable
              }
            })
      }

      window.api.addNewApp(payload)
      if (targetExe) setTargetExe('')

      setBaseline(savedDraft)
      setDraft(savedDraft)
      setStatus('saved')
      setArtworkKey((key) => key + 1)
      onTitleSaved?.(savedDraft.title)
      setFocusAfterSave(true)

      void refreshLibrary({
        library: 'sideload',
        runInBackground: true,
        checkForUpdates: false
      })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const handleOpenAdvancedSettings = () => {
    const go = () => {
      closeSettingsModal()
      void navigate('/settings/advanced')
    }
    if (!isDirty) {
      go()
      return
    }
    showDialogModal({
      title: t(
        'translation:settings.sideload.unsavedTitle',
        'Discard unsaved changes?'
      ),
      message: t(
        'translation:settings.sideload.unsavedMessage',
        'Your changes to {{title}} have not been saved.',
        { title: baseline.title }
      ),
      type: 'MESSAGE',
      buttons: [
        {
          text: t('translation:settings.sideload.keepEditing', 'Keep editing'),
          variant: 'primary'
        },
        {
          text: t('translation:settings.sideload.discard', 'Discard changes'),
          variant: 'dangerSubtle',
          onClick: go
        }
      ]
    })
  }

  const executableDefaultPath =
    getPathDirectory(draft.executable) ||
    gameInfo.install.install_path ||
    gameInfo.folder_name ||
    winePrefix ||
    undefined

  return (
    <div className="sideloadAppEditor">
      <SettingsCard
        glyph={AppWindow}
        title={t('translation:settings.sideload.details', 'App details')}
      >
        <div className="sideloadAppEditor__field">
          <TextInputField
            label={tGame('sideload.info.title', 'Game/App Title')}
            placeholder={tGame(
              'sideload.placeholder.title',
              'Add a title to your Game/App'
            )}
            onChange={(newValue) =>
              updateDraft('title', removeSpecialcharacters(newValue))
            }
            htmlId="sideload-title"
            value={draft.title}
            maxLength={40}
            aria-invalid={titleError}
            aria-describedby={titleError ? 'sideload-title-error' : undefined}
          />
          {titleError && (
            <p
              className="sideloadAppEditor__error"
              id="sideload-title-error"
              role="alert"
            >
              {t('translation:settings.sideload.error.title', 'Enter a title')}
            </p>
          )}
        </div>
        <SettingRow
          label={t('translation:settings.sideload.platform', 'Platform')}
          className="sideloadAppEditor__platformRow"
        >
          <span className="sideloadAppEditor__platformValue">
            <PlatformIcon platform={installPlatform ?? ''} />
            <span>{platformName}</span>
          </span>
        </SettingRow>
      </SettingsCard>

      <SettingsCard
        glyph={Play}
        title={t('translation:settings.sideload.launch', 'Launch')}
      >
        {!isBrowser && hasLaunchUrl && (
          <Alert variant="info">
            {t(
              'translation:settings.sideload.storeLinkHint',
              'This entry launches through its store link. Choose an executable only if you want to launch it directly instead.'
            )}
          </Alert>
        )}
        {!isBrowser && (
          <>
            <div className="sideloadAppEditor__field">
              <PathSelectionBox
                type="file"
                onPathChange={(value) => updateDraft('executable', value)}
                path={draft.executable}
                placeholder={tGame('sideload.info.exe', 'Select Executable')}
                pathDialogTitle={tGame('box.sideload.exe', 'Select Executable')}
                pathDialogDefaultPath={executableDefaultPath}
                pathDialogFilters={getSideloadFileFilters(installPlatform)}
                htmlId="sideload-exe"
                label={t(
                  'translation:settings.sideload.executable',
                  'Executable'
                )}
                noDeleteButton
                aria-invalid={executableError}
                aria-describedby={
                  executableError ? 'sideload-exe-error' : undefined
                }
              />
              {executableError && (
                <p
                  className="sideloadAppEditor__error"
                  id="sideload-exe-error"
                  role="alert"
                >
                  {t(
                    'translation:settings.sideload.error.executable',
                    'Select an executable'
                  )}
                </p>
              )}
            </div>
            {showDetectedSoftware && (
              <ProtonShortcuts
                shortcuts={protonShortcuts}
                selectedExe={draft.executable}
                onSelect={(executable) => updateDraft('executable', executable)}
                loaded={shortcutsLoaded}
              />
            )}
          </>
        )}
        {isBrowser && (
          <>
            <div className="sideloadAppEditor__field">
              <TextInputField
                label={t(
                  'translation:settings.sideload.browserUrl',
                  'Browser URL'
                )}
                placeholder={tGame(
                  'sideload.placeholder.url',
                  'Paste the Game URL here'
                )}
                onChange={(newValue) => updateDraft('browserUrl', newValue)}
                onBlur={() =>
                  setDraft((previous) => ({
                    ...previous,
                    browserUrl: normalizeBrowserUrl(previous.browserUrl)
                  }))
                }
                htmlId="sideload-game-url"
                value={draft.browserUrl}
                aria-invalid={browserUrlError}
                aria-describedby={
                  browserUrlError ? 'sideload-game-url-error' : undefined
                }
              />
              {browserUrlError && (
                <p
                  className="sideloadAppEditor__error"
                  id="sideload-game-url-error"
                  role="alert"
                >
                  {t(
                    'translation:settings.sideload.error.browserUrl',
                    'Enter a valid URL'
                  )}
                </p>
              )}
            </div>
            <div className="sideloadAppEditor__field">
              <TextInputField
                label={tGame('sideload.info.useragent', 'Custom User Agent')}
                placeholder={tGame(
                  'sideload.placeholder.useragent',
                  'Write a custom user agent here to be used on this browser app/game'
                )}
                onChange={(newValue) =>
                  updateDraft('customUserAgent', newValue)
                }
                htmlId="sideload-user-agent"
                value={draft.customUserAgent}
              />
            </div>
            <div className="sideloadAppEditor__field">
              <ToggleSwitch
                htmlId="launch-fullscreen"
                value={draft.launchFullScreen}
                handleChange={(event) =>
                  updateDraft('launchFullScreen', event.target.checked)
                }
                title={tGame(
                  'sideload.info.fullscreen',
                  'Launch Fullscreen (F11 to exit)'
                )}
              />
            </div>
          </>
        )}
      </SettingsCard>

      <SettingsCard
        glyph={ImageIcon}
        title={t('translation:settings.sideload.artwork', 'Artwork')}
      >
        <ArtworkFields
          key={artworkKey}
          title={draft.title}
          imageUrl={draft.imageUrl}
          heroUrl={draft.heroUrl}
          setImageUrl={(value) => updateDraft('imageUrl', value)}
          setHeroUrl={(value) => updateDraft('heroUrl', value)}
          hasSgdbKey={hasSgdbKey}
          onAdvancedSettings={handleOpenAdvancedSettings}
          squareLabel={t(
            'translation:settings.sideload.squareArt',
            'Square art'
          )}
          heroLabel={t(
            'translation:settings.sideload.heroArt',
            'Cover/Hero art'
          )}
          squarePreviewSrc={draft.imageUrl || draft.heroUrl || fallbackImage}
          heroPreviewSrc={draft.heroUrl || draft.imageUrl || fallbackImage}
          className="sideloadAppEditor__artwork"
        />
      </SettingsCard>

      <div className="sideloadAppEditor__footer">
        <div
          className={classNames('sideloadAppEditor__status', {
            'sideloadAppEditor__status--saved': !isDirty && status === 'saved'
          })}
          role="status"
          aria-live="polite"
          tabIndex={-1}
        >
          {isDirty ? (
            <>
              <span
                className="sideloadAppEditor__statusDot"
                aria-hidden="true"
              />
              {t('translation:settings.sideload.unsaved', 'Unsaved changes')}
            </>
          ) : status === 'saved' ? (
            <>
              <Icon glyph={CircleCheck} size="sm" />
              {t('translation:settings.sideload.saved', 'Changes saved')}
            </>
          ) : null}
        </div>
        <div className="sideloadAppEditor__footerActions">
          <Button
            variant="secondary"
            size="md"
            onClick={handleDiscard}
            disabled={!isDirty || saving}
          >
            {t('translation:settings.sideload.discard', 'Discard changes')}
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={handleSave}
            disabled={!canSave}
          >
            {t('translation:settings.sideload.save', 'Save changes')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function SideloadAppEditor(props: Props) {
  const { gameInfo } = useContext(SettingsContext)
  if (!gameInfo) return null
  return <SideloadAppEditorContent gameInfo={gameInfo} {...props} />
}
