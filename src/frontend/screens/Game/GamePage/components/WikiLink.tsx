import { Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'

type Props = {
  wikiLink: string
}

export default function WikiLink({ wikiLink }: Props) {
  const { i18n } = useTranslation('gamepage')

  return (
    <p className="wikiLink">
      <Info />
      <span>
        <Trans i18nKey="wikiLink" ns="gamepage" i18n={i18n} shouldUnescape>
          Important information about this game, read this:&nbsp;
          <Link to={wikiLink}>Open page</Link>
        </Trans>
      </span>
    </p>
  )
}
