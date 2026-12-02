import { useTranslation } from 'react-i18next'
import Alert from '../Alert'
import FortniteLinuxCopy from './FortniteLinuxCopy'

export default function FortniteLinuxNotice() {
  const { t } = useTranslation()

  return (
    <Alert
      className="anticheatInfo anticheatInfo--fortnite"
      variant="info"
      title={t('anticheat.fortnite_linux.title', 'Fortnite on Linux (beta)')}
    >
      <FortniteLinuxCopy />
    </Alert>
  )
}
