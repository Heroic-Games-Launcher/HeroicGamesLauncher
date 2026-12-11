import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ExtraInfo, GameInfo, Runner } from 'common/types'
import { Badge } from 'frontend/components/UI'

interface Props {
  gameInfo: GameInfo
  genres: string[]
  runner: Runner
  extraInfo?: ExtraInfo | null
}

const PLATFORM_LABELS: Record<string, string> = {
  Windows: 'Windows',
  windows: 'Windows',
  Win32: 'Windows',
  Mac: 'macOS',
  osx: 'macOS',
  Linux: 'Linux',
  linux: 'Linux',
  Browser: 'Browser'
}

const withHint = (label: string, hint: string) => `${label}. ${hint}`

const GameBadges = ({ gameInfo, genres, runner, extraInfo }: Props) => {
  const { t } = useTranslation()
  const platforms = gameInfo.install.platform
    ? [gameInfo.install.platform]
    : gameInfo.availablePlatforms?.length
      ? gameInfo.availablePlatforms
      : ['Windows']
  const platformLabels = Array.from(
    new Set(platforms.map((platform) => PLATFORM_LABELS[platform] ?? platform))
  )
  const visibleGenres = genres.filter((genre) => genre.trim() !== '')

  const drmBadge = () => {
    if (runner !== 'steam' || !extraInfo?.steamDrm) {
      return null
    }
    const drm = extraInfo.steamDrm
    const notice = drm.notice?.trim()
    if (notice) {
      const label = /denuvo/i.test(notice)
        ? t('game.drm.denuvo', 'Denuvo')
        : t('game.drm.thirdParty', 'Third-party DRM')
      return (
        <Badge
          variant="error"
          glyph={ShieldAlert}
          title={notice}
          ariaLabel={withHint(label, notice)}
        >
          {label}
        </Badge>
      )
    }
    if (drm.steamDrm) {
      const hint = t(
        'game.drm.steamHint',
        'Steam DRM wrapper detected. This game needs the Steam client.'
      )
      const label = t('game.drm.steam', 'Steam DRM')
      return (
        <Badge
          variant="warning"
          glyph={ShieldAlert}
          title={hint}
          ariaLabel={withHint(label, hint)}
        >
          {label}
        </Badge>
      )
    }
    if (drm.steamworks) {
      // Copy pending the owner's review.
      const hint = t(
        'game.drm.steamworksHint',
        'Steamworks API detected. This game may need the Steam client.'
      )
      const label = t('game.drm.steamworks', 'Needs Steam')
      return (
        <Badge
          variant="warning"
          glyph={ShieldAlert}
          title={hint}
          ariaLabel={withHint(label, hint)}
        >
          {label}
        </Badge>
      )
    }
    if (drm.scanned && !drm.storeChecked) {
      const hint = t(
        'game.drm.noSteamHint',
        'No Steam DRM wrapper found. Third-party DRM was not checked.'
      )
      const label = t('game.drm.noSteam', 'No Steam DRM')
      return (
        <Badge
          variant="neutral"
          glyph={ShieldCheck}
          title={hint}
          ariaLabel={withHint(label, hint)}
        >
          {label}
        </Badge>
      )
    }
    if (drm.scanned) {
      const hint = t(
        'game.drm.noneHint',
        'No Steam DRM or third-party DRM notice found. This does not guarantee the game runs without Steam.'
      )
      const label = t('game.drm.none', 'No DRM found')
      return (
        <Badge
          variant="neutral"
          glyph={ShieldCheck}
          title={hint}
          ariaLabel={withHint(label, hint)}
        >
          {label}
        </Badge>
      )
    }
    return null
  }

  return (
    <div className="gamePage__badges">
      {platformLabels.map((platformLabel) => (
        <Badge key={platformLabel} variant="strong">
          {platformLabel}
        </Badge>
      ))}
      {drmBadge()}
      {visibleGenres.map((genre) => (
        <Badge key={genre} variant="neutral">
          {genre}
        </Badge>
      ))}
    </div>
  )
}

export default GameBadges
