import { ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import Button from '../Button'
import CachedImage from '../CachedImage'
import Icon from '../Icon'
import type { CarouselImage } from '.'

interface FullscreenViewerProps {
  images: CarouselImage[]
  index: number
  label: string
  failedSources: ReadonlySet<string>
  placeholder?: ReactNode
  onChange: (index: number) => void
  onClose: () => void
}

const FullscreenViewer = ({
  images,
  index,
  label,
  failedSources,
  placeholder,
  onChange,
  onClose
}: FullscreenViewerProps) => {
  const { t } = useTranslation()
  const total = images.length
  const image = images[index]
  const hasMany = total > 1
  const [loadedSources, setLoadedSources] = useState<ReadonlySet<string>>(
    () => new Set()
  )
  const [failedInViewer, setFailedInViewer] = useState<ReadonlySet<string>>(
    () => new Set()
  )
  const imageFailed =
    failedSources.has(image.src) || failedInViewer.has(image.src)
  const isLoading = !imageFailed && !loadedSources.has(image.src)
  const closeRef = useRef<HTMLButtonElement>(null)
  const previousRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)

  const markLoaded = (src: string) => {
    setLoadedSources((previous) =>
      previous.has(src) ? previous : new Set(previous).add(src)
    )
  }

  const markFailed = (src: string) => {
    setFailedInViewer((previous) =>
      previous.has(src) ? previous : new Set(previous).add(src)
    )
  }

  const goTo = useCallback(
    (offset: number) => {
      onChange((index + offset + total) % total)
    },
    [index, total, onChange]
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }

      if (event.key === 'Tab') {
        const buttons = [closeRef, previousRef, nextRef]
          .map((ref) => ref.current)
          .filter((button): button is HTMLButtonElement => Boolean(button))
        if (buttons.length === 0) return

        event.preventDefault()
        const activeIndex = buttons.indexOf(
          document.activeElement as HTMLButtonElement
        )
        const direction = event.shiftKey ? -1 : 1
        const nextIndex =
          activeIndex === -1
            ? 0
            : (activeIndex + direction + buttons.length) % buttons.length
        buttons[nextIndex].focus()
        return
      }

      if (!hasMany) return

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goTo(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        goTo(1)
      }
    },
    [goTo, hasMany, onClose]
  )

  // Move focus into the dialog on open, and keep the keys inside it.
  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [handleKeyDown])

  return createPortal(
    <div
      className="CarouselFullscreen"
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <Button
        ref={closeRef}
        variant="ghost"
        size="md"
        className="CarouselFullscreen__control CarouselFullscreen__close"
        aria-label={t('carousel.close', 'Close full screen view')}
        title={t('carousel.close', 'Close full screen view')}
        onClick={onClose}
        icon={<Icon glyph={X} size="lg" />}
      />

      {hasMany && (
        <Button
          ref={previousRef}
          variant="ghost"
          size="md"
          className="CarouselFullscreen__control CarouselFullscreen__previous"
          aria-label={t('carousel.previous', 'Previous image')}
          title={t('carousel.previous', 'Previous image')}
          onClick={() => goTo(-1)}
          icon={<Icon glyph={ChevronLeft} size="lg" />}
        />
      )}

      {imageFailed && placeholder ? (
        <div className="CarouselFullscreen__placeholder">{placeholder}</div>
      ) : (
        <CachedImage
          key={image.src}
          src={image.src}
          alt={image.alt}
          loading="eager"
          className="CarouselFullscreen__image"
          onLoad={() => markLoaded(image.src)}
          onFinalError={() => markFailed(image.src)}
        />
      )}

      {isLoading && (
        <div className="CarouselFullscreen__loading" role="status">
          <span className="CarouselFullscreen__spinner" aria-hidden="true" />
          <span className="CarouselFullscreen__announce">
            {t('carousel.loading', 'Loading image')}
          </span>
        </div>
      )}

      {hasMany && (
        <Button
          ref={nextRef}
          variant="ghost"
          size="md"
          className="CarouselFullscreen__control CarouselFullscreen__next"
          aria-label={t('carousel.next', 'Next image')}
          title={t('carousel.next', 'Next image')}
          onClick={() => goTo(1)}
          icon={<Icon glyph={ChevronRight} size="lg" />}
        />
      )}

      <p
        className="CarouselFullscreen__counter"
        aria-live="polite"
        aria-atomic="true"
      >
        {t('carousel.position', '{{index}} of {{total}}', {
          index: index + 1,
          total
        })}
        <span className="CarouselFullscreen__announce">, {image.alt}</span>
      </p>
    </div>,
    document.body
  )
}

export default FullscreenViewer
