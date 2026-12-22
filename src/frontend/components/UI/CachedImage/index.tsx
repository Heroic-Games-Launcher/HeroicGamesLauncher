import React, { useCallback, useEffect, useRef, useState } from 'react'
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

const CachedImage = ({
  src,
  fallback,
  onError,
  onLoad,
  onFinalError,
  className,
  ...imgProps
}: Props) => {
  const [useCache, setUseCache] = useState(isCacheableSource(src))
  const [loaded, setLoaded] = useState(false)
  const [useFallback, setUseFallback] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)
  // Effective src for which `onLoad` already fired, so the
  // already-complete check in the effect below doesn't call it a
  // second time if the real load event also arrives.
  const loadNotifiedForRef = useRef<string | undefined>(undefined)

  let finalSrc = useFallback ? fallback : src
  finalSrc =
    useCache && finalSrc
      ? `imagecache://${encodeURIComponent(finalSrc)}`
      : finalSrc

  const prevSrcRef = useRef(src)

  useEffect(() => {
    if (prevSrcRef.current !== src) {
      prevSrcRef.current = src
      setUseFallback(false)
      setUseCache(isCacheableSource(src))
    }

    const img = imgRef.current
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded((prev) => (prev ? prev : true))
      if (loadNotifiedForRef.current !== finalSrc) {
        loadNotifiedForRef.current = finalSrc
        onLoad?.({
          currentTarget: img,
          target: img
        } as unknown as React.SyntheticEvent<HTMLImageElement, Event>)
      }
    } else {
      setLoaded((prev) => (prev ? false : prev))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src])

  const handleError = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
      // if not cached, tried with the real
      if (useCache) {
        setUseCache(false)
      } else {
        // if not cached and can't access real, try with the fallback
        if (fallback && !useFallback) {
          setUseFallback(true)
          setUseCache(fallback.startsWith('http'))
        } else {
          onFinalError?.()
        }
      }
      onError?.(e)
    },
    [useCache, onError, fallback, useFallback, onFinalError]
  )

  const handleLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
      setLoaded(true)
      if (loadNotifiedForRef.current !== finalSrc) {
        loadNotifiedForRef.current = finalSrc
        onLoad?.(e)
      }
    },
    [finalSrc, onLoad]
  )

  return (
    <img
      ref={imgRef}
      loading="lazy"
      {...imgProps}
      src={finalSrc}
      onLoad={handleLoad}
      onError={handleError}
      className={classNames(className, {
        loaded,
        loading: !loaded
      })}
    />
  )
}

export default React.memo(CachedImage)
