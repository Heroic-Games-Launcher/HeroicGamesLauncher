import { Trans, useTranslation } from 'react-i18next'

export default function AnticheatDisabledMessage() {
  const { i18n } = useTranslation('gamepage')

  return (
    <Trans
      i18nKey="install.anticheat-warning.disabled_installation"
      ns="gamepage"
      i18n={i18n}
      shouldUnescape
    >
      This game uses anticheat software that is not compatible with your
      operating system or the support was not enabled by the game developers.
      This means that the multiplayer features will not work, and there is
      nothing you (or the Heroic team) can do about it.
      <br />
      <br />
      To install this game and try it anyway, go to Settings, Advanced, and
      check the option to allow the installation of games with broken or denied
      anticheat.
      <br />
      <br />
      Note that there is no solution for this and you will risk getting banned
      in the game.
    </Trans>
  )
}
