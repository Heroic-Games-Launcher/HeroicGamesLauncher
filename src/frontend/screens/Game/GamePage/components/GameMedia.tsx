import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { GameInfo } from 'common/types'
import { Carousel, StoreBadge } from 'frontend/components/UI'
import type { CarouselImage } from 'frontend/components/UI/Carousel'
import HeroicIcon from 'frontend/assets/heroic-icon.svg?react'
import GameContext from '../../GameContext'

interface Props {
  gameInfo: GameInfo
}

const STORE_NAMES: Record<string, string> = {
  legendary: 'Epic Games',
  gog: 'GOG',
  nile: 'Amazon Games',
  zoom: 'ZOOM',
  itchio: 'itch.io',
  sideload: 'Sideloaded',
  'humble-bundle': 'Humble Bundle'
}

const GameMedia = ({ gameInfo }: Props) => {
  const { t } = useTranslation('gamepage')
  const navigate = useNavigate()
  const { gameExtraInfo, runner } = useContext(GameContext)

  const title = gameInfo.overrides?.title || gameInfo.title
  const screenshots = gameExtraInfo?.screenshots
  const background = gameExtraInfo?.background || gameInfo.art_background
  const cover =
    gameInfo.overrides?.art_cover || gameInfo.art_cover || gameExtraInfo?.cover
  const logo = gameInfo.art_logo
  const storeUrl = gameExtraInfo?.storeUrl || gameInfo.store_url
  const openStorePage = t('game.openStorePage', 'Open game page')

  const images = useMemo<CarouselImage[]>(() => {
    if (screenshots?.length) {
      return screenshots.map(({ full, thumbnail }, index) => ({
        src: full,
        thumbnail,
        alt: t('game.screenshotAlt', '{{title}} screenshot {{index}}', {
          title,
          index: index + 1
        })
      }))
    }

    const artwork: CarouselImage[] = []
    const addArtwork = (image: Omit<CarouselImage, 'src'>, src?: string) => {
      if (src && !artwork.some((item) => item.src === src)) {
        artwork.push({ ...image, src })
      }
    }

    addArtwork(
      { alt: t('game.backgroundAlt', '{{title}} artwork', { title }) },
      background
    )
    addArtwork(
      {
        alt: t('game.coverAlt', '{{title}} cover art', { title }),
        fit: 'contain'
      },
      cover
    )
    addArtwork(
      {
        alt: t('game.logoAlt', '{{title}} logo', { title }),
        fit: 'contain'
      },
      logo
    )

    return artwork
  }, [screenshots, background, cover, logo, title, t])

  const storeBadge = storeUrl ? (
    <button
      type="button"
      className="gamePage__storeLink"
      title={openStorePage}
      aria-label={openStorePage}
      onClick={() =>
        navigate(`/store-page?store-url=${encodeURIComponent(storeUrl)}`)
      }
    >
      <StoreBadge runner={runner} />
    </button>
  ) : (
    <StoreBadge runner={runner} title={STORE_NAMES[runner] ?? runner} />
  )

  return (
    <Carousel
      className="gamePage__media"
      images={images}
      label={t('game.screenshots', 'Screenshots')}
      placeholder={
        <HeroicIcon
          role="img"
          aria-label={t('game.heroicLogoAlt', 'Heroic Games Launcher logo')}
        />
      }
      badge={storeBadge}
    />
  )
}

export default GameMedia
