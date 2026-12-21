import './index.scss'

import { ReactNode, useEffect, useRef, useState } from 'react'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'
import { Folder, LoaderCircle, Search } from 'lucide-react'
import {
  Alert,
  CachedImage,
  Icon,
  SteamGridDBPicker
} from 'frontend/components/UI'
import TextInputWithIconField from 'frontend/components/UI/TextInputWithIconField'
import fallbackImage from 'frontend/assets/heroic_card.jpg'
import { SIDELOAD_IMAGE_FILTERS, toFileUrl } from 'frontend/helpers/sideload'

type SgdbTarget = 'square' | 'cover'

type Props = {
  title: string
  imageUrl: string
  heroUrl: string
  setImageUrl: (val: string) => void
  setHeroUrl: (val: string) => void
  hasSgdbKey: boolean
  onAdvancedSettings: () => void
  squareLabel: string
  heroLabel: string
  header?: ReactNode
  searching?: boolean
  squarePreviewSrc?: string
  heroPreviewSrc?: string
  openPickerOnMount?: SgdbTarget
  className?: string
}

export default function ArtworkFields({
  title,
  imageUrl,
  heroUrl,
  setImageUrl,
  setHeroUrl,
  hasSgdbKey,
  onAdvancedSettings,
  squareLabel,
  heroLabel,
  header,
  searching = false,
  squarePreviewSrc,
  heroPreviewSrc,
  openPickerOnMount,
  className
}: Props) {
  const { t } = useTranslation('gamepage')
  const [imageLoading, setImageLoading] = useState(false)
  const [sgdbTarget, setSgdbTarget] = useState<SgdbTarget | null>(() =>
    hasSgdbKey ? (openPickerOnMount ?? null) : null
  )
  const pickerRef = useRef<HTMLDivElement>(null)
  const squarePreviewRef = useRef<HTMLButtonElement>(null)
  const heroPreviewRef = useRef<HTMLButtonElement>(null)
  const restoreFocusTarget = useRef<SgdbTarget | null>(null)

  const squareSrc = squarePreviewSrc ?? (imageUrl || fallbackImage)
  const heroSrc = heroPreviewSrc ?? (heroUrl || imageUrl || fallbackImage)

  useEffect(() => {
    if (sgdbTarget) {
      const picker = pickerRef.current
      const searchInput = picker?.querySelector<HTMLInputElement>(
        '#steamgriddb-search'
      )
      if (searchInput) {
        searchInput.focus()
      } else {
        picker
          ?.querySelector<HTMLButtonElement>('.SteamGridDBPicker__close')
          ?.focus()
      }
      return
    }

    const target = restoreFocusTarget.current
    if (!target) return
    restoreFocusTarget.current = null
    if (target === 'square') squarePreviewRef.current?.focus()
    else heroPreviewRef.current?.focus()
  }, [sgdbTarget])

  function openPicker(target: SgdbTarget) {
    if (!hasSgdbKey) return
    setSgdbTarget(target)
  }

  function closePicker(target: SgdbTarget | null = sgdbTarget) {
    restoreFocusTarget.current = target
    setSgdbTarget(null)
  }

  function handlePickerKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    closePicker()
  }

  async function handleSelectLocalImage(target: SgdbTarget) {
    const path = await window.api.openDialog({
      buttonLabel: t('box.select.button', 'Select'),
      properties: ['openFile'],
      title: t('box.select.image', 'Select Image'),
      filters: SIDELOAD_IMAGE_FILTERS
    })

    if (!path) return
    const fileUrl = toFileUrl(path)
    if (target === 'cover') setHeroUrl(fileUrl)
    else setImageUrl(fileUrl)
  }

  if (sgdbTarget) {
    return (
      <div
        ref={pickerRef}
        className="sideloadArtworkPicker"
        onKeyDown={handlePickerKeyDown}
      >
        <SteamGridDBPicker
          initialTitle={title}
          mode={sgdbTarget === 'cover' ? 'heroes' : 'grids'}
          onClose={() => closePicker()}
          onSelect={(url: string) => {
            if (sgdbTarget === 'cover') {
              setHeroUrl(url)
            } else if (url !== imageUrl) {
              setImageLoading(true)
              setImageUrl(url)
            }
            closePicker(sgdbTarget)
          }}
        />
      </div>
    )
  }

  const renderPreview = (
    target: SgdbTarget,
    src: string,
    label: string,
    imageClassName?: string,
    loading = false
  ) => {
    const overlay = (
      <>
        {loading && (
          <div className="imageLoadingOverlay">
            <Icon glyph={LoaderCircle} size="xl" className="spinner" />
          </div>
        )}
        {hasSgdbKey && !searching && !loading && (
          <div className="imageHoverOverlay">
            <Icon glyph={Search} size="xl" />
          </div>
        )}
      </>
    )
    const image = (
      <CachedImage
        className={classNames('appImage', imageClassName, {
          blackWhiteImage: searching
        })}
        src={src}
        onLoad={() => setImageLoading(false)}
        onError={() => setImageLoading(false)}
      />
    )
    const containerClassName = classNames('appImageContainer', {
      hasSgdbKey,
      searching,
      loading,
      heroImageContainer: target === 'cover'
    })

    if (hasSgdbKey) {
      return (
        <button
          type="button"
          ref={target === 'cover' ? heroPreviewRef : squarePreviewRef}
          className={containerClassName}
          onClick={() => openPicker(target)}
          aria-label={label}
        >
          {image}
          {overlay}
        </button>
      )
    }

    return (
      <div className={containerClassName}>
        {image}
        {overlay}
      </div>
    )
  }

  return (
    <div className={classNames('sideloadArtworkFields', className)}>
      <div className="sideloadImagesMain">
        {header}
        {!hasSgdbKey && (
          <Alert variant="warning">
            {t(
              'edit-game.sgdb.no-key-prefix',
              'To search SteamGridDB for cover art, add an API key in'
            )}{' '}
            <button
              type="button"
              className="sgdbWarningLink"
              onClick={onAdvancedSettings}
            >
              {t('edit-game.sgdb.no-key-link', 'Settings → Advanced')}
            </button>
            .
          </Alert>
        )}
        <div className="sideloadImagesForm">
          <TextInputWithIconField
            label={squareLabel}
            placeholder={t(
              'sideload.placeholder.image',
              'Paste an URL of an Image or select one from your computer'
            )}
            onChange={(newValue: string) => setImageUrl(newValue)}
            htmlId="sideload-image"
            value={imageUrl}
            icon={<Icon glyph={Folder} size="md" />}
            onIconClick={() => handleSelectLocalImage('square')}
          />
          <TextInputWithIconField
            label={heroLabel}
            placeholder={t(
              'sideload.placeholder.image',
              'Paste an URL of an Image or select one from your computer'
            )}
            onChange={(newValue: string) => setHeroUrl(newValue)}
            htmlId="sideload-cover"
            value={heroUrl}
            icon={<Icon glyph={Folder} size="md" />}
            onIconClick={() => handleSelectLocalImage('cover')}
          />
        </div>
      </div>
      <div className="sideloadImagesPreview">
        <span className="sideloadImagesPreview__caption">
          {t('sideload.images.preview', 'Preview')}
        </span>
        <div className="sideloadImages">
          {renderPreview(
            'square',
            squareSrc,
            squareLabel,
            undefined,
            imageLoading
          )}
          {renderPreview('cover', heroSrc, heroLabel, 'heroImage')}
        </div>
      </div>
    </div>
  )
}
