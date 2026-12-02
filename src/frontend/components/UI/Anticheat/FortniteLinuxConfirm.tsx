import type { TFunction } from 'i18next'
import FortniteLinuxCopy from './FortniteLinuxCopy'

export const FORTNITE_LINUX_TITLE = 'Fortnite on Linux (beta)'

/**
 * Payload for the install confirmation shown before installing Fortnite on
 * Linux. It uses the same canonical copy as the notice, without the tracker
 * note, and keeps the generic broken-anticheat wording out of the flow.
 */
export const getFortniteLinuxConfirmOptions = (
  t: TFunction,
  onContinue: () => void
) => ({
  title: t('anticheat.fortnite_linux.title', FORTNITE_LINUX_TITLE),
  message: <FortniteLinuxCopy showTrackerNote={false} />,
  buttons: [
    {
      text: t(
        'anticheat.fortnite_linux.continue_installation',
        'Continue installation'
      ),
      onClick: onContinue
    },
    {
      text: t('button.cancel', 'Cancel'),
      onClick: () => null
    }
  ]
})
