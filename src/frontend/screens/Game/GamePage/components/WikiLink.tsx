import { Link } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'

import { Alert } from 'frontend/components/UI'

type Props = {
  wikiLink: string
}

export default function WikiLink({ wikiLink }: Props) {
  const { i18n } = useTranslation('gamepage')

  return (
    <Alert variant="warning" className="wikiLink">
      <Trans i18nKey="wikiLink" ns="gamepage" i18n={i18n} shouldUnescape>
        Important information about this game, read this:&nbsp;
        <Link to={wikiLink}>Open page</Link>
      </Trans>
    </Alert>
  )
}
