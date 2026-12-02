import { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { createNewWindow } from 'frontend/helpers'

export const LINUX_SETUP_GUIDE =
  'https://www.easy.ac/support/articles#linux-setup'

type Props = {
  // The confirmation dialog reuses the notice copy without the tracker note.
  showTrackerNote?: boolean
}

/**
 * Canonical Fortnite on Linux copy, shared by the game page, the install
 * dialog notice and the install confirmation.
 */
export default function FortniteLinuxCopy({ showTrackerNote = true }: Props) {
  const { t } = useTranslation()

  const onGuideClick = (event: MouseEvent) => {
    event.preventDefault()
    createNewWindow(LINUX_SETUP_GUIDE)
  }

  return (
    <>
      <span className="fortniteLinuxCopy__body">
        {t(
          'anticheat.fortnite_linux.body',
          "Epic has enabled Easy Anti-Cheat for Linux in Fortnite. Fortnite runs in Heroic through Proton on systems that meet Epic's requirements: Secure Boot (using your distro's keys), TPM 2.0, and IOMMU enabled."
        )}
      </span>
      <span className="fortniteLinuxCopy__caveat">
        {t(
          'anticheat.fortnite_linux.caveat',
          'Steam Deck and SteamOS are not supported for Fortnite yet.'
        )}
      </span>
      {showTrackerNote && (
        <span className="fortniteLinuxCopy__trackerNote">
          {t(
            'anticheat.fortnite_linux.tracker_note',
            'AreWeAntiCheatYet may still list Fortnite as unsupported.'
          )}
        </span>
      )}
      <a
        className="link fortniteLinuxCopy__guide"
        href="#"
        onClick={onGuideClick}
      >
        {t('anticheat.fortnite_linux.guide', "Read Epic's Linux setup guide")}
      </a>
    </>
  )
}
