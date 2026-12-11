import React, { useEffect, useRef, useState } from 'react'
import classNames from 'classnames'

interface CachedImageProps {
  src: string
  fallback?: string
  className?: string
  onLoad?: (e: React.SyntheticEvent<HTMLImageElement, Event>) => void
  onError?: (e: React.SyntheticEvent<HTMLImageElement, Event>) => void
  /** Called once src and fallback both failed */
  onFinalError?: () => void
}

type Props = React.ImgHTMLAttributes<HTMLImageElement> & CachedImageProps

const isCacheableSource = (src?: string) =>
  Boolean(src?.startsWith('http') || src?.startsWith('file://'))

const CachedImage = (props: Props) => {
  const [useCache, setUseCache] = useState(isCacheableSource(props.src))
  const [loaded, setLoaded] = useState(false)
  const [useFallback, setUseFallback] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)
  // Effective src for which `onLoad` already fired, so the
  // already-complete check in the effect below doesn't call it a
  // second time if the real load event also arrives.
  const loadNotifiedForRef = useRef<string | undefined>(undefined)

  let src = useFallback ? props.fallback : props.src
  src = useCache && src ? `imagecache://${encodeURIComponent(src)}` : src

  useEffect(() => {
    setUseFallback(false)
    setUseCache(isCacheableSource(props.src))

    // An image served from cache can already be complete by the time
    // effects run on mount/remount — possibly without its load event
    // ever reaching React. Detect that here instead of waiting
    // forever for an `onLoad` that will never fire (which left cards
    // stuck invisible after navigating back to the library).
    const img = imgRef.current
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true)
      if (loadNotifiedForRef.current !== src) {
        loadNotifiedForRef.current = src
        props.onLoad?.({
          currentTarget: img,
          target: img
        } as unknown as React.SyntheticEvent<HTMLImageElement, Event>)
      }
    } else {
      setLoaded(false)
    }
    // Only re-check when props.src changes; the effective src is
    // derived from it (plus cache/fallback state handled by onLoad/onError).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.src])

  const onError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    // if not cached, tried with the real
    if (useCache) {
      setUseCache(false)
    } else {
      // if not cached and can't access real, try with the fallback
      if (props.fallback && !useFallback) {
        setUseFallback(true)
        setUseCache(props.fallback.startsWith('http'))
      } else {
        props.onFinalError?.()
      }
    }
    props.onError?.(e)
  }

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    setLoaded(true)
    if (loadNotifiedForRef.current !== src) {
      loadNotifiedForRef.current = src
      props.onLoad?.(e)
    }
  }

  // Not DOM attributes
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { onFinalError, fallback, ...imgProps } = props

  return (
    <img
      ref={imgRef}
      loading="lazy"
      {...imgProps}
      src={src}
      onLoad={handleLoad}
      onError={onError}
      className={classNames(props.className, {
        loaded,
        loading: !loaded
      })}
    />
  )
}

export default CachedImage
