import './index.css'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import { DMQueueElement } from 'common/types'
import { Alert, Button } from 'frontend/components/UI'
import ContextProvider from 'frontend/state/ContextProvider'
import { getPendingUpdates } from 'frontend/helpers/pendingUpdates'

interface Props {
  queueElements: DMQueueElement[]
  onViewUpdates: () => void
}

export default function UpdatesBanner({ queueElements, onViewUpdates }: Props) {
  const { t } = useTranslation()
  const {
    gameUpdates,
    libraryStatus,
    epic,
    gog,
    amazon,
    itchio,
    zoom,
    steam,
    humbleBundle
  } = useContext(ContextProvider)

  const pendingUpdates = getPendingUpdates({
    gameUpdates,
    libraryStatus,
    queueElements,
    libraries: [
      epic.library,
      gog.library,
      amazon.library,
      itchio.library,
      zoom.library,
      steam.library,
      humbleBundle.library
    ]
  })

  if (pendingUpdates.length === 0) {
    return null
  }

  return (
    <Alert
      variant="info"
      glyph={RefreshCw}
      className="DownloadManager__updatesBanner"
      title={t('download-manager.updates.banner.title', {
        count: pendingUpdates.length,
        defaultValue_one: '{{count}} game update available',
        defaultValue_other: '{{count}} game updates available'
      })}
      actions={
        <Button size="sm" onClick={onViewUpdates}>
          {t('download-manager.updates.banner.action', 'View updates')}
        </Button>
      }
    >
      {t(
        'download-manager.updates.banner.description',
        'Update them one by one or all at once.'
      )}
    </Alert>
  )
}
