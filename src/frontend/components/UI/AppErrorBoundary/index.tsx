import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useRouteError } from 'react-router-dom'
import { ArrowLeft, RefreshCw, RotateCcw } from 'lucide-react'

import AppErrorPanel, {
  type AppErrorMenuAction,
  type AppErrorPanelVariant
} from '../AppErrorPanel'

type ErrorVariant = Extract<AppErrorPanelVariant, 'page' | 'shell'>

interface AppErrorScreenProps {
  variant: ErrorVariant
  error: unknown
  route?: string
  onBackToLibrary?: () => void
  onRetry?: () => void
  onReload?: () => void
}

/**
 * Shared crash screen. `page` renders inside the app shell and replaces the
 * page content only; `shell` renders full screen when the shell itself could
 * not load.
 */
// Used by the Storybook stories, which ts-prune does not scan.
// ts-prune-ignore-next
export function AppErrorScreen({
  variant,
  error,
  route,
  onBackToLibrary,
  onRetry,
  onReload
}: AppErrorScreenProps) {
  const { t } = useTranslation()
  const isPage = variant === 'page'

  const menuActionsBefore: AppErrorMenuAction[] =
    isPage && onRetry
      ? [
          {
            id: 'retry',
            label: t('error.retry-page', 'Try this page again'),
            icon: RotateCcw,
            onSelect: onRetry
          }
        ]
      : []

  return (
    <AppErrorPanel
      variant={variant}
      title={
        isPage
          ? t('error.page.title', "This page couldn't load")
          : t('error.boundary.title', 'Something went wrong')
      }
      subtitle={
        isPage
          ? t(
              'error.page.subtitle',
              'The rest of Heroic is still working. Go back to your library, or try this page again.'
            )
          : t(
              'error.boundary.subtitle',
              "Heroic couldn't finish loading this screen. Reloading usually fixes it."
            )
      }
      error={error}
      route={route}
      primaryAction={
        isPage
          ? {
              label: t('error.back-to-library', 'Back to library'),
              icon: ArrowLeft,
              onClick: onBackToLibrary
            }
          : {
              label: t('error.reload', 'Reload Heroic'),
              icon: RefreshCw,
              onClick: onReload
            }
      }
      menuActionsBefore={menuActionsBefore}
      logCrash
      autoFocusTitle
    />
  )
}

/** Full-screen boundary for errors thrown by the app shell itself. */
export default function AppErrorBoundary() {
  const error = useRouteError()
  const location = useLocation()

  const route = `${location.pathname}${location.search}${location.hash}`

  return (
    <AppErrorScreen
      variant="shell"
      error={error}
      route={route}
      onReload={() => window.location.reload()}
    />
  )
}

/** Boundary for the pathless route that wraps the pages inside the shell. */
export function PageErrorBoundary() {
  const error = useRouteError()
  const location = useLocation()
  const navigate = useNavigate()

  const route = `${location.pathname}${location.search}${location.hash}`

  return (
    <AppErrorScreen
      variant="page"
      error={error}
      route={route}
      onBackToLibrary={() => navigate('/')}
      onRetry={() => navigate(route, { replace: true })}
    />
  )
}
