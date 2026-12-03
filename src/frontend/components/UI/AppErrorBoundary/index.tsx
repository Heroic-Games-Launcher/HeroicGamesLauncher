import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  isRouteErrorResponse,
  useLocation,
  useNavigate,
  useRouteError
} from 'react-router-dom'
import classNames from 'classnames'
import {
  ArrowLeft,
  Copy,
  Download,
  EllipsisVertical,
  ExternalLink,
  FolderOpen,
  RefreshCw,
  RotateCcw,
  TriangleAlert
} from 'lucide-react'

import Badge from '../Badge'
import Button from '../Button'
import Icon from '../Icon'
import Panel from '../Panel'
import { isLogTooLarge } from './logReport'
import './index.css'

const GITHUB_NEW_ISSUE_URL =
  'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/issues/new?template=bug_report.yaml'

type ErrorVariant = 'page' | 'shell'

type ErrorInfo = {
  name: string
  message: string
  stack: string
}

type Feedback = {
  tone: 'success' | 'error'
  message: string
}

type MenuAction = {
  id: string
  label: string
  icon: typeof FolderOpen
  onSelect: () => void
  separated?: boolean
}

function safeStringify(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    // Circular or otherwise unserializable values
    return Object.prototype.toString.call(value)
  }
}

function normalizeError(error: unknown): ErrorInfo {
  if (isRouteErrorResponse(error)) {
    return {
      name: `HTTP ${error.status}`,
      message: safeStringify(error.data) || error.statusText || 'Unknown error',
      stack: ''
    }
  }

  if (error instanceof Error) {
    return {
      name: error.name || 'Error',
      message: error.message || safeStringify(error) || 'Unknown error',
      stack: error.stack ?? ''
    }
  }

  return {
    name: 'Error',
    message: safeStringify(error) || 'Unknown error',
    stack: ''
  }
}

async function writeToClipboard(text: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }
  } catch {
    // Fall through to the Electron clipboard, which does not need a
    // permission prompt and works even when the document is not focused.
  }

  const electronClipboard = window.api?.clipboardWriteText as
    | ((value: string) => void | Promise<void>)
    | undefined

  if (!electronClipboard) {
    throw new Error('Clipboard is unavailable')
  }

  await Promise.resolve(electronClipboard(text))
}

async function readHeroicLog(): Promise<string> {
  try {
    return (await window.api?.getLogContent?.({})) ?? ''
  } catch {
    return ''
  }
}

async function readSystemInfo(): Promise<string> {
  try {
    const info = await window.api?.systemInfo?.get?.(false)
    return info ? JSON.stringify(info, null, 2) : ''
  } catch {
    return ''
  }
}

function reportFileName(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')

  return `heroic-error-report-${date.getFullYear()}${pad(
    date.getMonth() + 1
  )}${pad(date.getDate())}-${pad(date.getHours())}${pad(
    date.getMinutes()
  )}${pad(date.getSeconds())}.txt`
}

function downloadTextFile(text: string, filename: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.append(anchor)

  try {
    anchor.click()
  } finally {
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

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

  const titleRef = useRef<HTMLHeadingElement>(null)
  const messageRef = useRef<HTMLParagraphElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)

  const [heroicVersion, setHeroicVersion] = useState('')
  const [versionSettled, setVersionSettled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [messageExpanded, setMessageExpanded] = useState(false)
  const [messageOverflows, setMessageOverflows] = useState(false)

  const [occurredAt] = useState(() => new Date().toISOString())
  const [reportMode, setReportMode] = useState<'copy' | 'download'>('copy')

  const errorInfo = useMemo(() => normalizeError(error), [error])

  const logRef = useRef<string | null>(null)
  const logRequestRef = useRef<Promise<string> | null>(null)

  const loadLog = useCallback(() => {
    if (logRef.current !== null) return Promise.resolve(logRef.current)

    if (!logRequestRef.current) {
      logRequestRef.current = readHeroicLog().then((log) => {
        logRef.current = log
        return log
      })
    }

    return logRequestRef.current
  }, [])

  useEffect(() => {
    let cancelled = false

    void loadLog().then((log) => {
      if (!cancelled) {
        setReportMode(isLogTooLarge(log) ? 'download' : 'copy')
      }
    })

    return () => {
      cancelled = true
    }
  }, [loadLog])

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  useEffect(() => {
    let cancelled = false

    Promise.resolve(window.api?.getHeroicVersion?.())
      .then((version) => {
        if (!cancelled && typeof version === 'string') {
          setHeroicVersion(version)
        }
      })
      .catch(() => {
        // The version is a nice-to-have, never block the screen on it
      })
      .finally(() => {
        if (!cancelled) setVersionSettled(true)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const element = messageRef.current
    if (!element || messageExpanded) return

    const measure = () => {
      setMessageOverflows(element.scrollHeight > element.clientHeight + 1)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)

    return () => observer.disconnect()
  }, [errorInfo.message, messageExpanded])

  useEffect(() => {
    if (!menuOpen) return

    const handlePointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [menuOpen])

  // Make sure the crash also ends up in the log, even if the user never
  // copies anything before closing Heroic. The version arrives asynchronously,
  // so guard against logging once per version update.
  const hasLoggedCrash = useRef(false)
  useEffect(() => {
    if (!versionSettled || hasLoggedCrash.current) return
    hasLoggedCrash.current = true

    try {
      window.api?.logError?.(
        [
          'Unexpected application error',
          `Route: ${route || 'unknown'}`,
          `Heroic version: ${heroicVersion || 'unknown'}`,
          `${errorInfo.name}: ${errorInfo.message}`,
          errorInfo.stack
        ]
          .filter(Boolean)
          .join('\n')
      )
    } catch {
      // The error boundary must never throw while reporting an error
    }
  }, [route, heroicVersion, errorInfo, versionSettled])

  const platform = useMemo(
    () =>
      typeof navigator === 'undefined'
        ? 'unknown'
        : `${navigator.platform || 'unknown'} — ${navigator.userAgent}`,
    []
  )

  const technicalDetails = useMemo(
    () =>
      [
        `Time: ${occurredAt}`,
        `Route: ${route || 'unknown'}`,
        `Heroic version: ${heroicVersion || 'unknown'}`,
        `Platform: ${platform}`,
        '',
        `${errorInfo.name}: ${errorInfo.message}`,
        errorInfo.stack ? `\nStack trace:\n${errorInfo.stack}` : ''
      ].join('\n'),
    [
      occurredAt,
      route,
      heroicVersion,
      platform,
      errorInfo.name,
      errorInfo.message,
      errorInfo.stack
    ]
  )

  const buildReport = useCallback(
    (log: string, systemInfo: string) =>
      [
        '=== Heroic Games Launcher error report ===',
        '',
        technicalDetails,
        '',
        '=== System information ===',
        systemInfo || '(unavailable)',
        '',
        '=== Heroic log ===',
        log.trim() || '(no log file found)'
      ].join('\n'),
    [technicalDetails]
  )

  const handleCopyReport = async () => {
    setBusy(true)
    setFeedback(null)

    try {
      const [log, systemInfo] = await Promise.all([loadLog(), readSystemInfo()])
      const report = buildReport(log, systemInfo)

      await writeToClipboard(report)
      setFeedback({
        tone: 'success',
        message: log.trim()
          ? t(
              'error.report-copied',
              'Error report copied. Paste it into your issue on GitHub.'
            )
          : t(
              'error.report-copied-no-log',
              'Error report copied, without the Heroic log (none was found).'
            )
      })
    } catch {
      setFeedback({
        tone: 'error',
        message: t(
          'error.copy-failed',
          'Could not copy. Try again, or open the log folder.'
        )
      })
    } finally {
      setBusy(false)
    }
  }

  const handleDownloadReport = async () => {
    setBusy(true)
    setFeedback(null)

    try {
      const [log, systemInfo] = await Promise.all([loadLog(), readSystemInfo()])

      downloadTextFile(buildReport(log, systemInfo), reportFileName())
      setFeedback({
        tone: 'success',
        message: t(
          'error.report-downloaded',
          'Error report downloaded. Attach it to your issue on GitHub.'
        )
      })
    } catch {
      setFeedback({
        tone: 'error',
        message: t(
          'error.report-download-failed',
          'Could not download the report. Try again.'
        )
      })
    } finally {
      setBusy(false)
    }
  }

  const handleOpenLogFolder = () => {
    try {
      window.api?.showLogFileInFolder?.({})
    } catch {
      // Nothing sensible to do if the folder cannot be opened
    }
  }

  const handleOpenIssue = () => {
    try {
      window.api?.openExternalUrl?.(GITHUB_NEW_ISSUE_URL)
    } catch {
      // Ignore
    }
  }

  const closeMenu = useCallback((returnFocus = true) => {
    setMenuOpen(false)
    if (returnFocus) {
      menuTriggerRef.current?.focus()
    }
  }, [])

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])'
      ) ?? []
    )
    const current = items.indexOf(document.activeElement as HTMLButtonElement)

    if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu()
      return
    }

    if (!items.length) return

    let next = -1
    if (event.key === 'ArrowDown') next = (current + 1) % items.length
    if (event.key === 'ArrowUp')
      next = (current - 1 + items.length) % items.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = items.length - 1

    if (next >= 0) {
      event.preventDefault()
      items[next].focus()
    }
  }

  const handleMenuToggle = () => {
    if (menuOpen) {
      closeMenu()
      return
    }

    setMenuOpen(true)
    // Move focus to the first action once the menu is mounted
    requestAnimationFrame(() => {
      menuRef.current
        ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
        ?.focus()
    })
  }

  const menuActions: MenuAction[] = [
    ...(isPage && onRetry
      ? [
          {
            id: 'retry',
            label: t('error.retry-page', 'Try this page again'),
            icon: RotateCcw,
            onSelect: onRetry
          }
        ]
      : []),
    {
      id: 'open-log-folder',
      label: t('error.open-log-folder', 'Open log folder'),
      icon: FolderOpen,
      onSelect: handleOpenLogFolder
    },
    {
      id: 'download-report',
      label: t('error.download-report', 'Download error report'),
      icon: Download,
      onSelect: handleDownloadReport
    },
    {
      id: 'report-issue',
      label: t('error.report-issue', 'Report on GitHub'),
      icon: ExternalLink,
      onSelect: handleOpenIssue,
      separated: true
    }
  ]

  return (
    <div
      className={classNames('AppError', `AppError--${variant}`)}
      data-variant={variant}
    >
      <Panel className="AppError__panel" padding="lg" tone="solid">
        <header className="AppError__header">
          <span className="AppError__icon" aria-hidden="true">
            <Icon glyph={TriangleAlert} size="lg" />
          </span>
          <div className="AppError__heading">
            <h1 className="AppError__title" ref={titleRef} tabIndex={-1}>
              {isPage
                ? t('error.page.title', "This page couldn't load")
                : t('error.boundary.title', 'Something went wrong')}
            </h1>
            <p className="AppError__subtitle">
              {isPage
                ? t(
                    'error.page.subtitle',
                    'The rest of Heroic is still working. Go back to your library, or try this page again.'
                  )
                : t(
                    'error.boundary.subtitle',
                    "Heroic couldn't finish loading this screen. Reloading usually fixes it."
                  )}
            </p>
          </div>
        </header>

        <div className="AppError__error">
          <Badge variant="error">{errorInfo.name}</Badge>
          <p
            className={classNames('AppError__message', {
              'is-expanded': messageExpanded
            })}
            ref={messageRef}
          >
            {errorInfo.message}
          </p>
          {messageOverflows && !messageExpanded && (
            <button
              type="button"
              className="AppError__show-full"
              onClick={() => setMessageExpanded(true)}
            >
              {t('error.show-full-message', 'Show full message')}
            </button>
          )}
        </div>

        {isPage && heroicVersion && (
          <p className="AppError__caption">
            {t('error.version-caption', 'Heroic {{version}}', {
              version: heroicVersion
            })}
          </p>
        )}

        <details className="AppError__details">
          <summary>{t('error.technical-details', 'Technical details')}</summary>
          <pre className="AppError__stack">{technicalDetails}</pre>
        </details>

        <div className="AppError__actions">
          {isPage ? (
            <Button
              icon={
                <Icon
                  glyph={ArrowLeft}
                  size="sm"
                  className="AppError__mirror"
                />
              }
              onClick={onBackToLibrary}
            >
              {t('error.back-to-library', 'Back to library')}
            </Button>
          ) : (
            <Button
              icon={<Icon glyph={RefreshCw} size="sm" />}
              onClick={onReload}
            >
              {t('error.reload', 'Reload Heroic')}
            </Button>
          )}

          <Button
            variant="secondary"
            icon={
              <Icon
                glyph={reportMode === 'download' ? Download : Copy}
                size="sm"
              />
            }
            onClick={() => {
              if (!busy) {
                void (reportMode === 'download'
                  ? handleDownloadReport()
                  : handleCopyReport())
              }
            }}
            aria-disabled={busy}
          >
            {busy
              ? t('error.preparing-report', 'Preparing…')
              : reportMode === 'download'
                ? t('error.download-report', 'Download error report')
                : t('error.copy-report', 'Copy error report')}
          </Button>

          <div
            className="AppError__menu"
            ref={menuRef}
            onBlur={(event) => {
              if (
                !menuRef.current?.contains(event.relatedTarget as Node | null)
              ) {
                setMenuOpen(false)
              }
            }}
          >
            <button
              type="button"
              ref={menuTriggerRef}
              className="AppError__menuTrigger"
              aria-label={t('error.more-actions', 'More actions')}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={handleMenuToggle}
              onKeyDown={(event) => {
                if (event.key === 'Escape') closeMenu()
              }}
            >
              <Icon glyph={EllipsisVertical} size="lg" />
            </button>

            {menuOpen && (
              <div
                className="AppError__menuPanel"
                role="menu"
                aria-label={t('error.more-actions', 'More actions')}
                onKeyDown={handleMenuKeyDown}
              >
                {menuActions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    role="menuitem"
                    className={classNames('AppError__menuItem', {
                      'is-separated': action.separated
                    })}
                    onClick={() => {
                      // Retry navigates away; every other action leaves the
                      // page in place, so keep the keyboard user on the trigger.
                      closeMenu(action.id !== 'retry')
                      action.onSelect()
                    }}
                  >
                    <Icon glyph={action.icon} size="sm" />
                    <span>{action.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="AppError__feedback" aria-live="polite">
          {feedback && (
            <p className={`AppError__feedback-message is-${feedback.tone}`}>
              {feedback.message}
            </p>
          )}
        </div>
      </Panel>
    </div>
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
