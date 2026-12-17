import { Runner } from 'common/types'
import EpicLogo from 'frontend/assets/epic-logo.svg?react'
import GOGLogo from 'frontend/assets/gog-logo.svg?react'
import SideLoad from 'frontend/assets/heroic-icon.svg?react'
import AmazonLogo from 'frontend/assets/amazon-logo.svg?react'
import ZoomLogo from 'frontend/assets/zoom-logo.svg?react'
import ItchioLogo from 'frontend/assets/itchio-logo.svg?react'
import SteamLogo from 'frontend/assets/steam-logo.svg?react'
import HumbleBundleLogo from 'frontend/assets/humble-bundle-logo.svg?react'

type Props = { runner: Runner; className?: string }

export default function StoreLogos({
  runner,
  className = 'store-icon'
}: Props) {
  switch (runner) {
    case 'legendary':
      return <EpicLogo className={className} />
    case 'gog':
      return <GOGLogo className={className} />
    case 'nile':
      return <AmazonLogo className={className} />
    case 'zoom':
      return <ZoomLogo className={className} />
    case 'itchio':
      return <ItchioLogo className={className} />
    case 'steam':
      return <SteamLogo className={className} />
    case 'humble-bundle':
      return <HumbleBundleLogo className={className} />
    default:
      return <SideLoad className={className} />
  }
}
