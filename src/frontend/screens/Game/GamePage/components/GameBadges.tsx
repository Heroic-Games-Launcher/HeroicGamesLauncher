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

const GameBadges = ({ gameInfo, genres, runner, extraInfo }: Props) => {
  const { t } = useTranslation()
  const rawPlatform = gameInfo.install.platform || 'Windows'
  const platformLabel = PLATFORM_LABELS[rawPlatform] ?? rawPlatform
  const visibleGenres = genres.filter((genre) => genre.trim() !== '')

  const drmBadge = () => {
    if (runner !== 'steam' || !extraInfo?.steamDrm) {
      return null
    }
    const drm = extraInfo.steamDrm
    const notice = drm.notice?.trim()
    if (notice) {
      return (
        <Badge variant="error" glyph={ShieldAlert} title={notice}>
          {/denuvo/i.test(notice)
            ? t('game.drm.denuvo', 'Denuvo')
            : t('game.drm.thirdParty', 'Third-party DRM')}
        </Badge>
      )
    }
    if (drm.steamDrm) {
      return (
        <Badge
          variant="warning"
          glyph={ShieldAlert}
          title={t(
            'game.drm.steamHint',
            'Steam DRM wrapper detected. This game needs the Steam client.'
          )}
        >
          {t('game.drm.steam', 'Steam DRM')}
        </Badge>
      )
    }
    if (drm.steamworks) {
      return (
        <Badge
          variant="warning"
          glyph={ShieldAlert}
          title={t(
            'game.drm.steamworksHint',
            'Steamworks API detected. This game may need the Steam client.'
          )}
        >
          {t('game.drm.steamworks', 'Needs Steam')}
        </Badge>
      )
    }
    if (drm.scanned && !drm.storeChecked) {
      return (
        <Badge
          variant="neutral"
          glyph={ShieldCheck}
          title={t(
            'game.drm.noSteamHint',
            'No Steam DRM wrapper found. Third-party DRM was not checked.'
          )}
        >
          {t('game.drm.noSteam', 'No Steam DRM')}
        </Badge>
      )
    }
    if (drm.scanned) {
      return (
        <Badge
          variant="success"
          glyph={ShieldCheck}
          title={t(
            'game.drm.noneHint',
            'No Steam DRM or third-party DRM notice found. This does not guarantee the game runs without Steam.'
          )}
        >
          {t('game.drm.none', 'No DRM detected')}
        </Badge>
      )
    }
    return null
  }

  return (
    <div className="gamePage__badges">
      <Badge variant="strong">{platformLabel}</Badge>
      {visibleGenres.map((genre) => (
        <Badge key={genre} variant="neutral">
          {genre}
        </Badge>
      ))}
      {drmBadge()}
    </div>
  )
}

export default GameBadges
