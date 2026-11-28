import { useNavigate, useRouteError } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { TriangleAlert } from 'lucide-react'
import Button from '../Button'
import EmptyState from '../EmptyState'

// Shown instead of a page that threw while rendering, so Heroic stays usable
// without a restart
export default function RouteError() {
  const { t } = useTranslation()
  const error = useRouteError()
  const navigate = useNavigate()

  return (
    <EmptyState
      glyph={TriangleAlert}
      title={t('route-error.title', 'Something went wrong on this page')}
      description={error instanceof Error ? error.message : String(error)}
      action={
        <>
          <Button onClick={() => navigate('/')}>
            {t('route-error.back-to-library', 'Back to Library')}
          </Button>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            {t('route-error.reload', 'Reload')}
          </Button>
        </>
      }
    />
  )
}
