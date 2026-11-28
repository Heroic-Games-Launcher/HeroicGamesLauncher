import { useEffect, useRef, useState } from 'react'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import Button from '../Button'
import CachedImage from '../CachedImage'
import Icon from '../Icon'
import './index.css'

export interface CarouselImage {
  src: string
  alt: string
  thumbnail?: string
  fit?: 'cover' | 'contain'
}

interface CarouselProps {
  images: CarouselImage[]
  label: string
  autoplayInterval?: number
  fallbackSrc?: string
  className?: string
}

const DEFAULT_AUTOPLAY_INTERVAL = 6000

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

const Carousel = ({
  images,
  label,
  autoplayInterval = DEFAULT_AUTOPLAY_INTERVAL,
  fallbackSrc,
  className
}: CarouselProps) => {
  const { t } = useTranslation()
  const total = images.length
  const hasMany = total > 1
  const canAutoplay = hasMany && autoplayInterval > 0

  const [current, setCurrent] = useState(0)
  const [isPlaying, setIsPlaying] = useState(
    () => canAutoplay && !prefersReducedMotion()
  )
  const [isHovered, setIsHovered] = useState(false)
  const [hasFocusWithin, setHasFocusWithin] = useState(false)
  const thumbnailsRef = useRef<HTMLDivElement>(null)

  const activeIndex = current < total ? current : 0
  const isRotating = isPlaying && canAutoplay && !isHovered && !hasFocusWithin

  useEffect(() => {
    if (!isRotating) return
    const timer = window.setTimeout(
      () => setCurrent((index) => (index + 1) % total),
      autoplayInterval
    )
    return () => window.clearTimeout(timer)
  }, [isRotating, activeIndex, total, autoplayInterval])

  useEffect(() => {
    const list = thumbnailsRef.current
    const thumbnail = list?.children[activeIndex] as HTMLElement | undefined
    if (!list || !thumbnail) return
    const start = thumbnail.offsetLeft - list.offsetLeft
    const end = start + thumbnail.offsetWidth
    if (start < list.scrollLeft) {
      list.scrollTo({ left: start })
    } else if (end > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: end - list.clientWidth })
    }
  }, [activeIndex])

  if (total === 0) return null

  const image = images[activeIndex]

  const goTo = (index: number) => setCurrent((index + total) % total)

  const handleBlur = (event: React.FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setHasFocusWithin(false)
    }
  }

  const playLabel = isPlaying
    ? t('carousel.pause', 'Pause slideshow')
    : t('carousel.play', 'Play slideshow')

  return (
    <section
      className={classNames('Carousel', className)}
      aria-roledescription={t('carousel.roleDescription', 'carousel')}
      aria-label={label}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setHasFocusWithin(true)}
      onBlur={handleBlur}
    >
      <div className="Carousel__stage">
        {hasMany && (
          <div className="Carousel__controls">
            {canAutoplay && (
              <Button
                variant="ghost"
                size="sm"
                className="Carousel__control"
                aria-label={playLabel}
                title={playLabel}
                onClick={() => setIsPlaying((playing) => !playing)}
                icon={<Icon glyph={isPlaying ? Pause : Play} size="sm" />}
              />
            )}
            <Button
              variant="ghost"
              size="sm"
              className="Carousel__control"
              aria-label={t('carousel.previous', 'Previous image')}
              title={t('carousel.previous', 'Previous image')}
              onClick={() => goTo(activeIndex - 1)}
              icon={<Icon glyph={ChevronLeft} size="sm" />}
            />
            <Button
              variant="ghost"
              size="sm"
              className="Carousel__control"
              aria-label={t('carousel.next', 'Next image')}
              title={t('carousel.next', 'Next image')}
              onClick={() => goTo(activeIndex + 1)}
              icon={<Icon glyph={ChevronRight} size="sm" />}
            />
          </div>
        )}

        <div
          className="Carousel__slides"
          aria-live={isRotating ? 'off' : 'polite'}
          aria-atomic="true"
        >
          <div
            key={image.src}
            role="group"
            aria-roledescription={t('carousel.slide', 'slide')}
            aria-label={t('carousel.position', '{{index}} of {{total}}', {
              index: activeIndex + 1,
              total
            })}
            className="Carousel__slide"
          >
            <CachedImage
              src={image.src}
              alt={image.alt}
              fallback={fallbackSrc}
              loading="eager"
              className={classNames('Carousel__image', {
                'Carousel__image--contain': image.fit === 'contain'
              })}
            />
          </div>
        </div>
      </div>

      {hasMany && (
        <div className="Carousel__thumbnails" ref={thumbnailsRef}>
          {images.map((item, index) => (
            <button
              key={item.src}
              type="button"
              className={classNames('Carousel__thumbnail', {
                'Carousel__thumbnail--active': index === activeIndex
              })}
              aria-label={t('carousel.show', 'Show image {{index}}', {
                index: index + 1
              })}
              aria-current={index === activeIndex ? 'true' : undefined}
              onClick={() => goTo(index)}
            >
              <CachedImage
                src={item.thumbnail ?? item.src}
                alt=""
                fallback={fallbackSrc}
                className={classNames('Carousel__thumbnailImage', {
                  'Carousel__image--contain': item.fit === 'contain'
                })}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export default Carousel
