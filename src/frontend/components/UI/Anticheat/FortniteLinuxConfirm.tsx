import type { TFunction } from 'i18next'
import FortniteLinuxCopy, { FORTNITE_LINUX_TITLE } from './FortniteLinuxCopy'

/**
 * Payload for the install confirmation shown before installing Fortnite on
 * Linux. It uses the same canonical copy as the notice, tracker note included,
 * and keeps the generic broken-anticheat wording out of the flow.
 */
export const getFortniteLinuxConfirmOptions = (
  t: TFunction,
  handleInstall: (path?: string, ignoreAnticheat?: boolean) => unknown,
  path?: string
) => ({
  title: t('anticheat.fortnite_linux.title', FORTNITE_LINUX_TITLE),
  message: <FortniteLinuxCopy />,
  buttons: [
    {
      text: t(
        'anticheat.fortnite_linux.continue_installation',
        'Continue installation'
      ),
      onClick: () => {
        void handleInstall(path, true)
      }
    },
    {
      text: t('button.cancel', 'Cancel'),
      onClick: () => null
    }
  ]
})
