import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { GameInfo } from 'common/types'
import { Carousel } from 'frontend/components/UI'
import type { CarouselImage } from 'frontend/components/UI/Carousel'
import heroicCard from 'frontend/assets/heroic_card.jpg'
import GameContext from '../../GameContext'

interface Props {
  gameInfo: GameInfo
}

const GameMedia = ({ gameInfo }: Props) => {
  const { t } = useTranslation('gamepage')
  const { gameExtraInfo } = useContext(GameContext)

  const title = gameInfo.overrides?.title || gameInfo.title
  const screenshots = gameExtraInfo?.screenshots
  const background = gameExtraInfo?.background || gameInfo.art_background
  const cover =
    gameInfo.overrides?.art_cover || gameInfo.art_cover || gameExtraInfo?.cover
  const logo = gameInfo.art_logo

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

    if (artwork.length) return artwork

    return [
      {
        src: heroicCard,
        alt: t('game.heroicLogoAlt', 'Heroic Games Launcher logo'),
        fit: 'contain'
      }
    ]
  }, [screenshots, background, cover, logo, title, t])

  return (
    <Carousel
      className="gamePage__media"
      images={images}
      label={t('game.screenshots', 'Screenshots')}
      fallbackSrc={heroicCard}
    />
  )
}

export default GameMedia
