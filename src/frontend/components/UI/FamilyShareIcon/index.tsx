import { useTranslation } from 'react-i18next'
import Tooltip from '../Tooltip'
import { Users } from 'lucide-react'
import { useState } from 'react'

const FamilyShareIcon = () => {
  const { t } = useTranslation('gamepage')

  const [showTooltip, setShowTooltip] = useState(false)

  const usersIcon = (
    <span
      className="family-share-icon"
      onMouseOver={() => setShowTooltip(true)}
    >
      <Users />
    </span>
  )

  return (
    <Tooltip
      content={t('label.steam-family-share', 'Steam Family Sharing')}
      asChild
      skipTooltip={!showTooltip}
    >
      {usersIcon}
    </Tooltip>
  )
}

export default FamilyShareIcon
