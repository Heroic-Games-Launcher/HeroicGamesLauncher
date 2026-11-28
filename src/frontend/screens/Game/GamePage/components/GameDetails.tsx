import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { GameInfo } from 'common/types'
import { DetailList } from 'frontend/components/UI'
import type { DetailItem } from 'frontend/components/UI/DetailList'
import { getIntlLocale } from 'frontend/helpers'
import { getReleaseDate } from 'frontend/helpers/releaseDate'
import GameContext from '../../GameContext'
import { usePlayStats } from './GameStats'

interface Props {
  gameInfo: GameInfo
  showPlayStats: boolean
  achievementPercentage?: number
}

const GameDetails = ({
  gameInfo,
  showPlayStats,
  achievementPercentage
}: Props) => {
  const { t, i18n } = useTranslation('gamepage')
  const playStats = usePlayStats(gameInfo, achievementPercentage)
  const { gameExtraInfo, wikiInfo, is } = useContext(GameContext)

  const releaseDate = getReleaseDate(
    wikiInfo?.pcgamingwiki?.releaseDate,
    gameExtraInfo?.releaseDate,
    is,
    getIntlLocale(i18n.language)
  )
  const installPlatform = gameInfo.install.platform

  const items: DetailItem[] = []

  if (gameInfo.developer) {
    items.push({
      label: t('info.developer', 'Developer'),
      value: gameInfo.developer
    })
  }

  if (releaseDate) {
    items.push({
      label: t('label.releaseDate', 'Release date'),
      value: releaseDate
    })
  }

  if (gameInfo.is_installed && installPlatform) {
    items.push({
      label: t('info.installedPlatform', 'Installed platform'),
      value: installPlatform === 'osx' ? 'macOS' : installPlatform
    })
  }

  if (showPlayStats) {
    items.push(...playStats)
  }

  return (
    <section className="gameDetails gamePage__infoColumn">
      <h3 className="gamePage__infoTitle">
        {t('game.detailsSection', 'Details')}
      </h3>
      <DetailList layout="inline" items={items} />
    </section>
  )
}

export default GameDetails
