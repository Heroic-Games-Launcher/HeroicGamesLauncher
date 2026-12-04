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
  const { wikiInfo, gameExtraInfo, runner, is } = useContext(GameContext)

  const pcgamingwiki = wikiInfo?.pcgamingwiki
  const applegamingwiki = wikiInfo?.applegamingwiki

  const {
    metacritic: wikiMetacritic,
    opencritic: wikiOpenCritic,
    igdb
  } = pcgamingwiki ?? {}
  // Providers resolved outside PCGamingWiki win over whatever came from its
  // wikitext, which has been unreliable since the 2026 server migration.
  const metacritic = wikiInfo?.scores?.metacritic ?? wikiMetacritic
  const opencritic = wikiInfo?.scores?.opencritic ?? wikiOpenCritic
  const metacriticScore = metacritic?.score || gameExtraInfo?.score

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

  if (metacriticScore) {
    items.push({
      label: 'MetaCritic',
      value: <ScoreValue value={metacriticScore} />,
      title: clickToOpen,
      onClick: () =>
        createNewWindow(
          metacritic?.urlid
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
          igdb.urlid
            ? `https://www.igdb.com/games/${igdb.urlid}`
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

  const notAvailable = t('info.scoreNotAvailable', 'Not available')
  const emptyItems: DetailItem[] = [
    { label: 'Open Critic', value: notAvailable },
    { label: 'MetaCritic', value: notAvailable }
  ]
  if (is.mac && runner !== 'steam') {
    emptyItems.push({ label: 'AppleGamingWiki', value: notAvailable })
  }

  return (
    <section className="gameScores gamePage__infoColumn">
      <h3 className="gamePage__infoTitle">
        {t('info.game-scores', 'Game Scores')}
      </h3>
      <DetailList layout="inline" items={items.length ? items : emptyItems} />
    </section>
  )
}

export default Scores
