import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { FolderOpen } from 'lucide-react'

import { size } from 'frontend/helpers'
import { useAwaited } from 'frontend/hooks/useAwaited'
import {
  Alert,
  CachedImage,
  EmptyState,
  ProgressBar,
  SettingRow,
  Skeleton,
  Table
} from 'frontend/components/UI'

import type { TableColumn } from 'frontend/components/UI'
import './index.css'

import type { LibraryInfo } from 'backend/libraries/types'

type LibraryGame = LibraryInfo['games'][number]

function GameTitleCell({ game }: { game: LibraryGame }) {
  const gameInfo = useAwaited(window.api.getGameInfo, game.appName, game.runner)

  if (!gameInfo) return <Skeleton width="60%" height="14px" />

  return (
    <span className="LibraryGames__title">
      <CachedImage src={gameInfo.art_square} className="LibraryGames__art" />
      {gameInfo.title}
    </span>
  )
}

function GameSizeCell({ game }: { game: LibraryGame }) {
  const gameInfo = useAwaited(window.api.getGameInfo, game.appName, game.runner)
  return <>{gameInfo?.install.install_size ?? '-'}</>
}

const LibraryGameList = React.memo(function LibraryGameList({
  info
}: InfoProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const columns: TableColumn<LibraryGame>[] = useMemo(
    () => [
      {
        key: 'title',
        header: t('settings.libraries.gameList.game', 'Game'),
        render: (game) => <GameTitleCell game={game} />
      },
      {
        key: 'version',
        header: t('settings.libraries.gameList.version', 'Version'),
        render: (game) => game.version,
        collapseOnNarrow: true
      },
      {
        key: 'size',
        header: t('settings.libraries.gameList.size', 'Size'),
        align: 'end',
        render: (game) => <GameSizeCell game={game} />
      }
    ],
    [t]
  )

  if (!info.games.length)
    return (
      <EmptyState
        glyph={FolderOpen}
        title={t(
          'settings.libraries.libraryIsEmptyMessage',
          'This library contains no games'
        )}
      />
    )

  return (
    <Table
      columns={columns}
      rows={info.games}
      rowKey={(game) => `${game.runner}_${game.appName}`}
      caption={t(
        'settings.libraries.gamesInLibraryTitle',
        'Games in library ({{numOfGames}})',
        { numOfGames: info.games.length }
      )}
      density="compact"
      onRowClick={(game) =>
        navigate(`/gamepage/${game.runner}/${game.appName}`)
      }
    />
  )
})

interface InfoProps {
  info: LibraryInfo
}

const LibraryDiskSpaceInfo = React.memo(function LibraryDiskSpaceInfo({
  info
}: InfoProps) {
  const { t } = useTranslation()
  const percentUsed =
    ((info.totalSpace - info.freeSpace) / info.totalSpace) * 100

  return (
    <SettingRow
      label={t('settings.libraries.diskUsage', 'Disk usage')}
      description={t(
        'settings.libraries.diskUsageStat',
        '{{percentVal}}% ({{freeSpace}} free)',
        {
          percentVal: percentUsed.toFixed(),
          freeSpace: size(info.freeSpace)
        }
      )}
      layout="stacked"
    >
      <ProgressBar
        value={percentUsed}
        tone={percentUsed < 80 ? 'success' : 'warning'}
      />
    </SettingRow>
  )
})

interface Props {
  info: LibraryInfo | false
}

export default React.memo(function LibraryInfo({ info }: Props) {
  const { t } = useTranslation()

  if (!info)
    return (
      <Alert variant="warning">
        {t(
          'settings.libraries.infoUnreadable',
          'Failed to read library information. Make sure the disk containing the library is connected.'
        )}
      </Alert>
    )

  return (
    <>
      <LibraryDiskSpaceInfo info={info} />
      <LibraryGameList info={info} />
    </>
  )
})
