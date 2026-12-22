import { useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import GameContext from '../../GameContext'
import {
  DESCRIPTION_PREVIEW_LENGTH,
  truncateDescription
} from './truncate_description'

const Description = () => {
  const { t } = useTranslation('gamepage')
  const { gameExtraInfo, gameInfo } = useContext(GameContext)

  const description =
    gameExtraInfo?.about?.shortDescription ||
    gameExtraInfo?.about?.description ||
    gameInfo?.description ||
    gameInfo?.extra?.about?.shortDescription ||
    gameInfo?.extra?.about?.description ||
    t('generic.noDescription', 'No description available')

  const isLong = description.length > DESCRIPTION_PREVIEW_LENGTH
  const [expanded, setExpanded] = useState(false)

  // A new game should always start collapsed.
  useEffect(() => setExpanded(false), [description])

  const visibleDescription = useMemo(
    () => (expanded ? description : truncateDescription(description)),
    [description, expanded]
  )

  const paragraphs = visibleDescription
    .split(/\n{2,}|\r\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)

  return (
    <section className="aboutGame" aria-label={t('game.about', 'About')}>
      <div className="summary">
        {paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      {isLong && (
        <button
          type="button"
          className="aboutGame__toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? t('game.showLess', 'Show less')
            : t('game.showMore', 'Show more')}
        </button>
      )}
    </section>
  )
}

export default Description
