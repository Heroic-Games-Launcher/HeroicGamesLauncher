import './index.scss'
import { KeyboardEvent, useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'
import { CircleCheck, Globe, Layers, Plus } from 'lucide-react'

import {
  SIDELOAD_PRESETS,
  type SideloadPreset,
  type SideloadPresetPlatform,
  isSideloadPresetAvailableOn
} from 'common/sideload_presets'
import {
  Badge,
  CachedImage,
  Icon,
  InfoTooltip,
  SectionHeader
} from 'frontend/components/UI'
import FeatureCard from 'frontend/components/UI/FeatureCard'
import Button from 'frontend/components/UI/Button'
import { ModalContent } from 'frontend/components/UI/Modal'
import ContextProvider from 'frontend/state/ContextProvider'
import fallbackImage from 'frontend/assets/heroic_card.jpg'

type Props = {
  platform: SideloadPresetPlatform
  onSelectPreset: (preset: SideloadPreset) => void
  onCustom: () => void
}

type PresetStatus = {
  installed: boolean
  prefixExists: boolean
  prefix?: string
}

function handleCardKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  onSelect: () => void
) {
  if (event.target !== event.currentTarget) return
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    onSelect()
  }
}

function PresetCard({
  preset,
  artwork,
  installed,
  onSelect
}: {
  preset: SideloadPreset
  artwork?: string
  installed: boolean
  onSelect: () => void
}) {
  const { t } = useTranslation('gamepage')
  const isLauncher = preset.kind === 'launcher'

  return (
    <div
      className={classNames('presetCard', {
        'presetCard--installed': installed
      })}
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => handleCardKeyDown(event, onSelect)}
      data-testid={`preset-${preset.id}`}
    >
      <FeatureCard
        className="presetCard__card"
        layout="inline"
        icon={
          <CachedImage
            className="presetCard__art"
            src={artwork || fallbackImage}
            fallback={fallbackImage}
            alt={preset.title}
          />
        }
        title={preset.title}
        description={t(preset.descriptionKey, preset.title)}
        meta={
          <>
            <Badge
              variant="neutral"
              glyph={isLauncher ? Layers : Globe}
              className="presetCard__typeBadge"
            >
              {isLauncher
                ? t('sideload.presets.badge-launcher', 'Launcher')
                : t('sideload.presets.badge-web', 'Web app')}
            </Badge>
            {installed && (
              <Badge variant="success" glyph={CircleCheck}>
                {t('sideload.presets.installed', 'Installed')}
              </Badge>
            )}
          </>
        }
        action={
          <div className="presetCard__actions">
            <Button
              variant={installed ? 'ghost' : 'secondary'}
              size="md"
              fullWidth
              onClick={(event) => {
                event.stopPropagation()
                onSelect()
              }}
              onKeyDown={(event) => event.stopPropagation()}
            >
              {installed
                ? t('sideload.presets.add-again', 'Add again')
                : t('sideload.presets.add', 'Add')}
            </Button>
          </div>
        }
      />
    </div>
  )
}

function CustomEntry({ onSelect }: { onSelect: () => void }) {
  const { t } = useTranslation('gamepage')

  return (
    <div
      className="presetCustomEntry"
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => handleCardKeyDown(event, onSelect)}
      data-testid="preset-custom"
    >
      <span className="presetCustomEntry__icon">
        <Icon glyph={Plus} size="lg" />
      </span>
      <span className="presetCustomEntry__text">
        <span className="presetCustomEntry__title">
          {t(
            'sideload.presets.custom.title',
            'Add a custom app, game or script'
          )}
        </span>
        <span className="presetCustomEntry__description">
          {t(
            'sideload.presets.custom.description',
            'Use any executable, script or web URL.'
          )}
        </span>
      </span>
      <Button
        variant="secondary"
        onClick={(event) => {
          event.stopPropagation()
          onSelect()
        }}
        onKeyDown={(event) => event.stopPropagation()}
      >
        {t('sideload.presets.custom.action', 'Custom')}
      </Button>
    </div>
  )
}

export default function PresetPicker({
  platform,
  onSelectPreset,
  onCustom
}: Props) {
  const { t } = useTranslation('gamepage')
  const { showDialogModal } = useContext(ContextProvider)
  const [artwork, setArtwork] = useState<Record<string, string>>({})
  const [statuses, setStatuses] = useState<Record<string, PresetStatus>>({})

  const availablePresets = useMemo(
    () =>
      SIDELOAD_PRESETS.filter((preset) =>
        isSideloadPresetAvailableOn(preset, platform)
      ),
    [platform]
  )

  useEffect(() => {
    let cancelled = false

    const loadArtwork = async () => {
      const entries = await Promise.all(
        availablePresets.map(async (preset) => {
          try {
            const art = await window.api.getSideloadPresetArtwork(preset.id)
            return [preset.id, art.square] as const
          } catch {
            return [preset.id, ''] as const
          }
        })
      )
      if (!cancelled) {
        setArtwork(Object.fromEntries(entries))
      }
    }

    void loadArtwork()
    return () => {
      cancelled = true
    }
  }, [availablePresets])

  useEffect(() => {
    let cancelled = false

    window.api
      .getSideloadPresetStatuses()
      .then((result) => {
        if (!cancelled) {
          setStatuses(result)
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [])

  const selectPreset = (preset: SideloadPreset) => {
    const status = statuses[preset.id]

    if (status?.installed || status?.prefixExists) {
      const prefix = status.prefix ?? ''
      showDialogModal({
        title: status.installed
          ? t(
              'sideload.presets.installed-warning.title',
              '{{title}} is already installed',
              { title: preset.title }
            )
          : t(
              'sideload.presets.prefix-warning.title',
              'A Wine prefix already exists'
            ),
        message: status.installed
          ? prefix
            ? t(
                'sideload.presets.installed-warning.message',
                'Continuing will run the preset again and may reinstall or overwrite files in {{prefix}}. You can change the prefix in the next step.',
                { prefix }
              )
            : t(
                'sideload.presets.installed-warning.no-prefix-message',
                'Continuing will run the preset again. You can adjust the setup in the next step.'
              )
          : t(
              'sideload.presets.prefix-warning.message',
              'Heroic found an existing prefix at {{prefix}}. Continuing will reuse it. You can change it in the next step.',
              { prefix }
            ),
        buttons: [
          {
            text: t('sideload.presets.warning.continue', 'Continue anyway'),
            variant: 'primary',
            onClick: () => onSelectPreset(preset)
          },
          { text: t('sideload.presets.warning.cancel', 'Cancel') }
        ],
        type: 'MESSAGE'
      })
      return
    }

    onSelectPreset(preset)
  }

  return (
    <ModalContent className="presetPicker">
      <SectionHeader
        title={t('sideload.presets.title', 'Add a game or app')}
        subtitle={t(
          'sideload.presets.subtitle',
          'Start from a preset, or add your own executable or web URL.'
        )}
      />

      <CustomEntry onSelect={onCustom} />

      <div className="presetPicker__sectionHeader">
        <span>
          {t('sideload.presets.or-use-presets', 'Or use one of our presets')}
        </span>
        <InfoTooltip
          content={t(
            'sideload.presets.disclaimer-short',
            'Presets download the official installer directly from the vendor. No third-party software is bundled.'
          )}
          label={t('sideload.presets.title', 'Add a game or app')}
        />
      </div>

      <div className="presetPicker__grid">
        {availablePresets.map((preset) => (
          <PresetCard
            key={preset.id}
            preset={preset}
            artwork={artwork[preset.id]}
            installed={Boolean(statuses[preset.id]?.installed)}
            onSelect={() => selectPreset(preset)}
          />
        ))}
      </div>
    </ModalContent>
  )
}
