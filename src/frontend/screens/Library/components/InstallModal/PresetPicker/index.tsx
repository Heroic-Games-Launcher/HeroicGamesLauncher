import './index.scss'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Globe, Layers } from 'lucide-react'

import {
  SIDELOAD_PRESETS,
  type SideloadPreset,
  type SideloadPresetPlatform,
  isSideloadPresetAvailableOn
} from 'common/sideload_presets'
import { Alert, CachedImage, Icon, SectionHeader } from 'frontend/components/UI'
import { ModalContent, ModalFooter } from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'
import fallbackImage from 'frontend/assets/heroic_card.jpg'

type Props = {
  platform: SideloadPresetPlatform
  onSelectPreset: (preset: SideloadPreset) => void
  onCustom: () => void
}

function PresetCard({
  preset,
  artwork,
  badgeIcon,
  badgeLabel,
  onSelect
}: {
  preset: SideloadPreset
  artwork?: string
  badgeIcon: typeof Globe
  badgeLabel: string
  onSelect: () => void
}) {
  const { t } = useTranslation('gamepage')

  return (
    <button
      type="button"
      className="presetCard"
      onClick={onSelect}
      data-testid={`preset-${preset.id}`}
    >
      <span className="presetCard__artWrap">
        <CachedImage
          className="presetCard__art"
          src={artwork || fallbackImage}
          fallback={fallbackImage}
        />
        <span className="presetCard__badge">
          <Icon glyph={badgeIcon} size="sm" />
          {badgeLabel}
        </span>
      </span>
      <span className="presetCard__title">{preset.title}</span>
      <span className="presetCard__description">
        {t(preset.descriptionKey, preset.title)}
      </span>
    </button>
  )
}

export default function PresetPicker({
  platform,
  onSelectPreset,
  onCustom
}: Props) {
  const { t } = useTranslation('gamepage')
  const [artwork, setArtwork] = useState<Record<string, string>>({})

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

  return (
    <>
      <ModalContent className="presetPicker">
        <SectionHeader
          title={t('sideload.presets.title', 'Add a game or app')}
          subtitle={t(
            'sideload.presets.subtitle',
            'Start from a preset, or add your own executable or web URL.'
          )}
        />
        <Alert variant="info" className="presetPicker__disclaimer">
          {t(
            'sideload.presets.disclaimer',
            'Presets download the official installer straight from the vendor and run it for you. Heroic bundles no third-party software, and some installers still need your input.'
          )}
        </Alert>

        <section className="presetPicker__group">
          <div className="presetPicker__grid">
            {availablePresets.map((preset) => {
              const isLauncher = preset.kind === 'launcher'
              return (
                <PresetCard
                  key={preset.id}
                  preset={preset}
                  artwork={artwork[preset.id]}
                  badgeIcon={isLauncher ? Layers : Globe}
                  badgeLabel={
                    isLauncher
                      ? t('sideload.presets.badge-launcher', 'Launcher')
                      : t('sideload.presets.badge-web', 'Web app')
                  }
                  onSelect={() => onSelectPreset(preset)}
                />
              )
            })}
          </div>
        </section>
      </ModalContent>
      <ModalFooter className="presetPickerFooter">
        <span className="presetPickerFooter__hint">
          {t(
            'sideload.presets.custom.hint',
            'Need something else? Add any executable, script or web URL.'
          )}
        </span>
        <Button
          variant="secondary"
          onClick={onCustom}
          data-testid="preset-custom"
        >
          {t('sideload.presets.custom.title', 'Custom')}
        </Button>
      </ModalFooter>
    </>
  )
}
