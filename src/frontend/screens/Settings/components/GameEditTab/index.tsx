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

type EditorMode = 'sideload' | 'store'

type Draft = {
  title: string
  imageUrl: string
  heroUrl: string
  executable: string
  browserUrl: string
  customUserAgent: string
  launchFullScreen: boolean
  targetExe: string
}

type Status = 'idle' | 'saved'

type Props = {
  onDirtyChange?: (dirty: boolean) => void
  onTitleSaved?: (title: string) => void
}

function draftFromGameInfo(
  gameInfo: GameInfo,
  mode: EditorMode,
  targetExeValue: string
): Draft {
  if (mode === 'sideload') {
    const { art_cover, art_square, install, title } = gameInfo
    return {
      title: title ?? '',
      imageUrl: art_square || '',
      heroUrl: art_cover && art_cover !== art_square ? art_cover || '' : '',
      executable: install?.executable || '',
      browserUrl: gameInfo.browserUrl || '',
      customUserAgent: gameInfo.customUserAgent || '',
      launchFullScreen: gameInfo.launchFullScreen ?? false,
      targetExe: ''
    }
  }

  const { overrides } = gameInfo
  return {
    title: overrides?.title || gameInfo.title || '',
    imageUrl: overrides?.art_square || gameInfo.art_square || '',
    heroUrl: overrides?.art_cover || gameInfo.art_cover || '',
    executable: '',
    browserUrl: '',
    customUserAgent: '',
    launchFullScreen: false,
    targetExe: targetExeValue || ''
  }
}

function hasSavedOverride(gameInfo: GameInfo): boolean {
  const { overrides } = gameInfo
  return Boolean(
    overrides?.title || overrides?.art_cover || overrides?.art_square
  )
}

function getPlatformName(platform: string | undefined): string {
  const key = (platform ?? '').toLowerCase()
  if (key === 'windows' || key === 'win32') return 'Windows'
  if (key === 'linux') return 'Linux'
  if (key === 'mac' || key === 'osx' || key === 'macos') return 'macOS'
  if (key === 'browser') return 'Browser'
  return platform ?? ''
}

function GameEditTabContent({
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
  const mode: EditorMode = gameInfo.runner === 'sideload' ? 'sideload' : 'store'

  const [baseline, setBaseline] = useState<Draft>(() =>
    draftFromGameInfo(gameInfo, mode, targetExe)
  )
  const [draft, setDraft] = useState<Draft>(() =>
    draftFromGameInfo(gameInfo, mode, targetExe)
  )
  const [status, setStatus] = useState<Status>('idle')
  const [saving, setSaving] = useState(false)
  const [hasSgdbKey, setHasSgdbKey] = useState(false)
  const [hasSavedMetadataOverride, setHasSavedMetadataOverride] = useState(
    () => mode === 'store' && hasSavedOverride(gameInfo)
  )
  const [protonShortcuts, setProtonShortcuts] = useState<
    ParsedProtonShorctut[]
  >([])
  const [shortcutsLoaded, setShortcutsLoaded] = useState(false)
  const [artworkKey, setArtworkKey] = useState(0)
  const [focusAfterSave, setFocusAfterSave] = useState(false)
  const savingRef = useRef(false)

  const installPlatform = gameInfo.install.platform
  const isBrowser = mode === 'sideload' && installPlatform === 'Browser'
  const launchUrl = gameInfo.launchUrl?.trim() ?? ''
  const hasLaunchUrl = Boolean(launchUrl)
  const showDetectedSoftware =
    mode === 'sideload' &&
    window.platform === 'linux' &&
    installPlatform === 'Windows'
  const showStoreLaunch =
    mode === 'store' &&
    Boolean(gameInfo.is_installed) &&
    gameInfo.runner !== 'steam' &&
    installPlatform !== 'Browser'
  const platformName = getPlatformName(installPlatform)

  const isDirty = useMemo(() => {
    if (mode === 'sideload') {
      return (
        draft.title !== baseline.title ||
        draft.imageUrl !== baseline.imageUrl ||
        draft.heroUrl !== baseline.heroUrl ||
        draft.executable !== baseline.executable ||
        draft.browserUrl !== baseline.browserUrl ||
        draft.customUserAgent !== baseline.customUserAgent ||
        draft.launchFullScreen !== baseline.launchFullScreen
      )
    }
    return (
      draft.title !== baseline.title ||
      draft.imageUrl !== baseline.imageUrl ||
      draft.heroUrl !== baseline.heroUrl ||
      draft.targetExe !== baseline.targetExe
    )
  }, [draft, baseline, mode])

  const titleError = draft.title.trim() === ''
  const executableError =
    mode === 'sideload' &&
    !isBrowser &&
    !hasLaunchUrl &&
    draft.executable.trim() === ''
  const browserUrlError =
    mode === 'sideload' && isBrowser && !isValidBrowserUrl(draft.browserUrl)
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

  const handleResetToDefault = () => {
    if (mode !== 'store') return
    setDraft((previous) => ({
      ...previous,
      title: gameInfo.title || '',
      imageUrl: gameInfo.art_square || '',
      heroUrl: gameInfo.art_cover || ''
    }))
    setArtworkKey((key) => key + 1)
  }

  const saveSideload = () => {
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
  }

  const saveStore = () => {
    const savedTitle = draft.title.trim()
    const savedImage = draft.imageUrl.trim()
    const savedHero = draft.heroUrl.trim()
    const metadataChanged =
      savedTitle !== baseline.title ||
      savedImage !== baseline.imageUrl ||
      savedHero !== baseline.heroUrl
    const override = {
      title: savedTitle === gameInfo.title ? '' : savedTitle,
      art_cover: savedHero === (gameInfo.art_cover ?? '') ? '' : savedHero,
      art_square: savedImage === (gameInfo.art_square ?? '') ? '' : savedImage
    }

    if (metadataChanged) {
      window.api.setGameMetadataOverride({
        appName: gameInfo.app_name,
        ...override
      })
    }
    if (draft.targetExe !== baseline.targetExe) {
      setTargetExe(draft.targetExe)
    }

    const savedDraft: Draft = {
      ...draft,
      title: savedTitle,
      imageUrl: savedImage,
      heroUrl: savedHero
    }
    setBaseline(savedDraft)
    setDraft(savedDraft)
    if (metadataChanged) {
      setHasSavedMetadataOverride(
        Boolean(override.title || override.art_cover || override.art_square)
      )
    }
    setStatus('saved')
    setArtworkKey((key) => key + 1)
    onTitleSaved?.(override.title || gameInfo.title || '')
    setFocusAfterSave(true)
  }

  const handleSave = () => {
    if (savingRef.current || !isDirty || !isValid) return
    savingRef.current = true
    setSaving(true)
    try {
      if (mode === 'sideload') saveSideload()
      else saveStore()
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
        'translation:settings.edit.unsavedTitle',
        'Discard unsaved changes?'
      ),
      message: t(
        'translation:settings.edit.unsavedMessage',
        'Your changes to {{title}} have not been saved.',
        { title: baseline.title }
      ),
      type: 'MESSAGE',
      buttons: [
        {
          text: t('translation:settings.edit.keepEditing', 'Keep editing'),
          variant: 'primary'
        },
        {
          text: t('translation:settings.edit.discard', 'Discard changes'),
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

  const squarePreviewSrc =
    mode === 'sideload'
      ? draft.imageUrl || draft.heroUrl || fallbackImage
      : draft.imageUrl ||
        gameInfo.art_square ||
        gameInfo.art_cover ||
        fallbackImage
  const heroPreviewSrc =
    mode === 'sideload'
      ? draft.heroUrl || draft.imageUrl || fallbackImage
      : draft.heroUrl ||
        gameInfo.art_cover ||
        gameInfo.art_square ||
        fallbackImage

  return (
    <div className="gameEditTab">
      <SettingsCard
        glyph={AppWindow}
        title={t('translation:settings.edit.details', 'Details')}
      >
        <div className="gameEditTab__field">
          <TextInputField
            label={tGame('sideload.info.title', 'Game/App Title')}
            placeholder={tGame(
              'sideload.placeholder.title',
              'Add a title to your Game/App'
            )}
            onChange={(newValue) =>
              updateDraft(
                'title',
                mode === 'sideload'
                  ? removeSpecialcharacters(newValue)
                  : newValue
              )
            }
            htmlId="sideload-title"
            value={draft.title}
            maxLength={40}
            aria-invalid={titleError}
            aria-describedby={titleError ? 'sideload-title-error' : undefined}
          />
          {titleError && (
            <p
              className="gameEditTab__error"
              id="sideload-title-error"
              role="alert"
            >
              {t('translation:settings.edit.error.title', 'Enter a title')}
            </p>
          )}
        </div>
        {mode === 'sideload' && (
          <SettingRow
            label={t('translation:settings.edit.platform', 'Platform')}
            className="gameEditTab__platformRow"
          >
            <span className="gameEditTab__platformValue">
              <PlatformIcon platform={installPlatform ?? ''} />
              <span>{platformName}</span>
            </span>
          </SettingRow>
        )}
      </SettingsCard>

      {mode === 'sideload' && (
        <SettingsCard
          glyph={Play}
          title={t('translation:settings.edit.launch', 'Launch')}
        >
          {!isBrowser && hasLaunchUrl && (
            <Alert variant="info">
              {t(
                'translation:settings.edit.storeLinkHint',
                'This entry launches through its store link. Choose an executable only if you want to launch it directly instead.'
              )}
            </Alert>
          )}
          {!isBrowser && (
            <>
              <div className="gameEditTab__field">
                <PathSelectionBox
                  type="file"
                  onPathChange={(value) => updateDraft('executable', value)}
                  path={draft.executable}
                  placeholder={tGame('sideload.info.exe', 'Select Executable')}
                  pathDialogTitle={tGame(
                    'box.sideload.exe',
                    'Select Executable'
                  )}
                  pathDialogDefaultPath={executableDefaultPath}
                  pathDialogFilters={getSideloadFileFilters(installPlatform)}
                  htmlId="sideload-exe"
                  label={t(
                    'translation:settings.edit.executable',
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
                    className="gameEditTab__error"
                    id="sideload-exe-error"
                    role="alert"
                  >
                    {t(
                      'translation:settings.edit.error.executable',
                      'Select an executable'
                    )}
                  </p>
                )}
              </div>
              {showDetectedSoftware && (
                <ProtonShortcuts
                  shortcuts={protonShortcuts}
                  selectedExe={draft.executable}
                  onSelect={(executable) =>
                    updateDraft('executable', executable)
                  }
                  loaded={shortcutsLoaded}
                />
              )}
            </>
          )}
          {isBrowser && (
            <>
              <div className="gameEditTab__field">
                <TextInputField
                  label={t(
                    'translation:settings.edit.browserUrl',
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
                    className="gameEditTab__error"
                    id="sideload-game-url-error"
                    role="alert"
                  >
                    {t(
                      'translation:settings.edit.error.browserUrl',
                      'Enter a valid URL'
                    )}
                  </p>
                )}
              </div>
              <div className="gameEditTab__field">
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
              <div className="gameEditTab__field">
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
      )}

      {showStoreLaunch && (
        <SettingsCard
          glyph={Play}
          title={t('translation:settings.edit.launch', 'Launch')}
        >
          <div className="gameEditTab__field">
            <PathSelectionBox
              type="file"
              onPathChange={(value) => updateDraft('targetExe', value)}
              path={draft.targetExe}
              placeholder={t(
                'translation:settings.edit.executableOverridePlaceholder',
                "Use the game's default executable"
              )}
              pathDialogTitle={t('translation:box.select.exe', 'Select EXE')}
              pathDialogDefaultPath={
                gameInfo.install?.install_path ||
                gameInfo.folder_name ||
                undefined
              }
              htmlId="edit-target-exe"
              label={t(
                'translation:settings.edit.executableOverride',
                'Executable override'
              )}
              aria-describedby="edit-target-exe-hint"
              afterInput={
                <p className="gameEditTab__hint" id="edit-target-exe-hint">
                  {t(
                    'translation:settings.edit.executableOverrideHint',
                    "Optional. Run this executable instead of the game's default one."
                  )}
                </p>
              }
            />
          </div>
        </SettingsCard>
      )}

      <SettingsCard
        glyph={ImageIcon}
        title={t('translation:settings.edit.artwork', 'Artwork')}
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
          squareLabel={t('translation:settings.edit.squareArt', 'Square art')}
          heroLabel={t('translation:settings.edit.heroArt', 'Cover/Hero art')}
          squarePreviewSrc={squarePreviewSrc}
          heroPreviewSrc={heroPreviewSrc}
          className="gameEditTab__artwork"
        />
      </SettingsCard>

      <div className="gameEditTab__footer">
        <div
          className={classNames('gameEditTab__status', {
            'gameEditTab__status--saved': !isDirty && status === 'saved'
          })}
          role="status"
          aria-live="polite"
          tabIndex={-1}
        >
          {isDirty ? (
            <>
              <span className="gameEditTab__statusDot" aria-hidden="true" />
              {t('translation:settings.edit.unsaved', 'Unsaved changes')}
            </>
          ) : status === 'saved' ? (
            <>
              <Icon glyph={CircleCheck} size="sm" />
              {t('translation:settings.edit.saved', 'Changes saved')}
            </>
          ) : null}
        </div>
        <div className="gameEditTab__footerActions">
          {mode === 'store' && hasSavedMetadataOverride && (
            <Button
              variant="secondary"
              size="md"
              onClick={handleResetToDefault}
              disabled={saving}
            >
              {t('translation:settings.edit.reset', 'Reset to default')}
            </Button>
          )}
          <Button
            variant="secondary"
            size="md"
            onClick={handleDiscard}
            disabled={!isDirty || saving}
          >
            {t('translation:settings.edit.discard', 'Discard changes')}
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={handleSave}
            disabled={!canSave}
          >
            {t('translation:settings.edit.save', 'Save changes')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function GameEditTab(props: Props) {
  const { gameInfo } = useContext(SettingsContext)
  if (!gameInfo) return null
  return <GameEditTabContent gameInfo={gameInfo} {...props} />
}
