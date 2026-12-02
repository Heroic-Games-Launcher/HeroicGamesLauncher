import { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { createNewWindow } from 'frontend/helpers'
import Alert from '../Alert'

const LINUX_SETUP_GUIDE = 'https://www.easy.ac/support/articles#linux-setup'

export default function FortniteLinuxNotice() {
  const { t } = useTranslation()

  const onGuideClick = (event: MouseEvent) => {
    event.preventDefault()
    createNewWindow(LINUX_SETUP_GUIDE)
  }

  return (
    <Alert
      className="anticheatInfo anticheatInfo--fortnite"
      variant="info"
      title={t('anticheat.fortnite_linux.title', 'Fortnite on Linux (beta)')}
    >
      <span className="anticheatInfo__fortniteBody">
        {t(
          'anticheat.fortnite_linux.body',
          "Epic has enabled Easy Anti-Cheat for Linux in Fortnite. Fortnite runs through Proton on systems that meet Epic's requirements: Secure Boot (using your distro's keys), TPM 2.0, and IOMMU enabled. Steam Deck and SteamOS are not supported for Fortnite yet."
        )}
      </span>
      <span className="anticheatInfo__fortniteNote">
        {t(
          'anticheat.fortnite_linux.tracker_note',
          'AreWeAntiCheatYet may still list Fortnite as unsupported.'
        )}
      </span>
      <a
        className="link anticheatInfo__fortniteGuide"
        href="#"
        onClick={onGuideClick}
      >
        {t('anticheat.fortnite_linux.guide', "Read Epic's Linux setup guide")}
      </a>
    </Alert>
  )
}
