import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { GameInfo } from 'common/types'
import { createNewWindow } from 'frontend/helpers'
import { DetailList } from 'frontend/components/UI'
import type { DetailItem } from 'frontend/components/UI/DetailList'
import { ScoreValue } from 'frontend/components/UI/Score'
import GameContext from '../../GameContext'

interface Props {
  gameInfo: GameInfo
}

const Scores = ({ gameInfo }: Props) => {
  const { t } = useTranslation('gamepage')
  const { wikiInfo } = useContext(GameContext)

  const pcgamingwiki = wikiInfo?.pcgamingwiki
  const applegamingwiki = wikiInfo?.applegamingwiki

  const { metacritic, opencritic, igdb } = pcgamingwiki ?? {}

  const title = gameInfo.overrides?.title || gameInfo.title
  const clickToOpen = t('info.clickToOpen', 'Click to open')

  const items: DetailItem[] = []

  if (opencritic?.score) {
    items.push({
      label: 'Open Critic',
      value: <ScoreValue value={opencritic.score} />,
      title: clickToOpen,
      onClick: () =>
        createNewWindow(
          opencritic.urlid
            ? `https://opencritic.com/game/${opencritic.urlid}`
            : `https://opencritic.com/search?criteria=${title}`
        )
    })
  }

  if (metacritic?.score) {
    items.push({
      label: 'MetaCritic',
      value: <ScoreValue value={metacritic.score} />,
      title: clickToOpen,
      onClick: () =>
        createNewWindow(
          metacritic.urlid
            ? `https://www.metacritic.com/game/pc/${metacritic.urlid}`
            : `https://www.metacritic.com/search/all/${title}/results`
        )
    })
  }

  if (igdb?.score) {
    items.push({
      label: 'IGDB',
      value: <ScoreValue value={igdb.score} />,
      title: clickToOpen,
      onClick: () =>
        createNewWindow(
          metacritic?.urlid
            ? `https://www.igdb.com/games/${metacritic.urlid}`
            : `https://www.igdb.com/search?type=1&q=${title}`
        )
    })
  }

  if (applegamingwiki?.crossoverRating) {
    items.push({
      label: 'AppleGamingWiki',
      value: <ScoreValue value={applegamingwiki.crossoverRating} />,
      title: clickToOpen,
      onClick: () =>
        createNewWindow(
          applegamingwiki.crossoverLink
            ? `https://www.codeweavers.com/compatibility/crossover/${applegamingwiki.crossoverLink}`
            : `https://www.codeweavers.com/compatibility?name=${title}&search=app#results`
        )
    })
  }

  if (!items.length) {
    return null
  }

  return (
    <section className="gameScores gamePage__infoColumn">
      <h3 className="gamePage__infoTitle">
        {t('info.game-scores', 'Game Scores')}
      </h3>
      <DetailList items={items} />
    </section>
  )
}

export default Scores
