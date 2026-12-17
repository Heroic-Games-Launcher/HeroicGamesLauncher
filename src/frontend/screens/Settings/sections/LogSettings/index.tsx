import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  Button,
  Icon,
  SettingsCard,
  UpdateComponent
} from 'frontend/components/UI'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Cloud,
  FolderOpen,
  LifeBuoy,
  Upload,
  WrapText
} from 'lucide-react'
import SettingsContext from '../../SettingsContext'
import './index.css'
import ContextProvider from 'frontend/state/ContextProvider'
import { GameInfo } from 'common/types'
import { openDiscordLink } from 'frontend/helpers'
import { faDiscord } from '@fortawesome/free-brands-svg-icons'
import useGlobalState from 'frontend/state/GlobalStateV2'
import classNames from 'classnames'

import type { GetLogFileArgs } from 'backend/logger/paths'

interface LogBoxProps {
  logFileContent: string
  wrapLines: boolean
  showWrapToggle: boolean
  onToggleWrap: () => void
}

const LogBox: React.FC<LogBoxProps> = ({
  logFileContent,
  wrapLines,
  showWrapToggle,
  onToggleWrap
}) => {
  const { t } = useTranslation()
  const boxRef = useRef<HTMLSpanElement>(null)
  const [atEnd, setAtEnd] = useState(false)
  const [scrollable, setScrollable] = useState(false)
  const atEndRef = useRef(atEnd)
  const prevWrapLines = useRef(wrapLines)
  const maxLines = 1000
  let sliced = false
  let lines = logFileContent.split('\n')
  if (lines.length > maxLines) {
    lines = ['...', ...lines.slice(-maxLines)]
    sliced = true
  }

  const syncScrollState = useCallback(() => {
    const box = boxRef.current
    if (!box) return
    const overflow = box.scrollHeight - box.clientHeight
    setScrollable(overflow > 8)
    const nextAtEnd = box.scrollTop >= overflow - 8
    atEndRef.current = nextAtEnd
    setAtEnd(nextAtEnd)
  }, [])

  useEffect(() => {
    const box = boxRef.current
    if (prevWrapLines.current !== wrapLines) {
      prevWrapLines.current = wrapLines
      // wrapping reflows the content: keep the view pinned to the end when
      // the user was already there, otherwise preserve the scroll position
      if (box && atEndRef.current) {
        box.scrollTop = box.scrollHeight
      }
    }
    syncScrollState()
  }, [logFileContent, wrapLines, syncScrollState])

  const jump = () => {
    const box = boxRef.current
    if (!box) return
    box.scrollTo({
      top: atEnd ? 0 : box.scrollHeight,
      behavior: 'smooth'
    })
  }

  const jumpLabel = atEnd
    ? t('setting.log.jump-to-start', 'Jump to the start of the log')
    : t('setting.log.jump-to-end', 'Jump to the end of the log')

  const wrapLabel = t('setting.log.wrap-lines', 'Wrap long lines')

  return (
    <>
      {sliced && (
        <span className="setting long-log-hint">
          {t(
            'settings.log.long-log-hint',
            'Log truncated, last 1000 lines are shown!'
          )}
        </span>
      )}
      <div className="log-box-wrapper">
        {showWrapToggle && (
          <Button
            className="log-wrap"
            variant="secondary"
            size="sm"
            icon={<Icon glyph={WrapText} size="md" strokeWidth={2} />}
            onClick={onToggleWrap}
            aria-pressed={wrapLines}
            title={wrapLabel}
            aria-label={wrapLabel}
          />
        )}
        {scrollable && (
          <Button
            className="log-jump"
            variant="secondary"
            size="sm"
            icon={
              <Icon
                glyph={atEnd ? ArrowUpToLine : ArrowDownToLine}
                size="md"
                strokeWidth={2}
              />
            }
            onClick={jump}
            title={jumpLabel}
            aria-label={jumpLabel}
          />
        )}
        <span
          className={classNames('setting log-box', {
            'is-wrapped': wrapLines
          })}
          ref={boxRef}
          onScroll={syncScrollState}
        >
          {lines.map((line, key) => {
            if (line.toLowerCase().includes(' err')) {
              return (
                <p key={key} className="log-error">
                  {line}
                </p>
              )
            } else if (line.toLowerCase().includes(' warn')) {
              return (
                <p key={key} className="log-warning">
                  {line}
                </p>
              )
            } else {
              return (
                <p key={key} className="log-info">
                  {line}
                </p>
              )
            }
          })}
        </span>
      </div>
    </>
  )
}

export default function LogSettings() {
  const { t } = useTranslation()
  const { appName, runner } = useContext(SettingsContext)
  const { setUploadLogFileProps } = useGlobalState.keys('setUploadLogFileProps')
  const isInSettingsMenu = appName === 'default'

  const [logFileContent, setLogFileContent] = useState<string>('')
  const [logFileExist, setLogFileExist] = useState<boolean>(false)
  const [showLogOf, setShowLogOf] = useState<GetLogFileArgs>(
    !runner ? {} : { appName, runner }
  )
  const [refreshing, setRefreshing] = useState<boolean>(true)
  const [wrapLines, setWrapLines] = useState<boolean>(false)

  const {
    epic,
    gog,
    amazon,
    zoom,
    itchio,
    steam,
    humbleBundle,
    sideloadedLibrary
  } = useContext(ContextProvider)

  const installedGames = useMemo<GameInfo[]>(
    () =>
      [
        ...epic.library,
        ...gog.library,
        ...amazon.library,
        ...zoom.library,
        ...itchio.library,
        ...humbleBundle.library,
        ...sideloadedLibrary
      ]
        .filter((game) => game.is_installed)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [
      epic.library,
      gog.library,
      amazon.library,
      sideloadedLibrary,
      zoom.library,
      itchio.library,
      humbleBundle.library
    ]
  )

  const isFetching = useRef<boolean>(false)

  const getLogContent = () => {
    if (isFetching.current) return
    isFetching.current = true
    void window.api
      .getLogContent(showLogOf)
      .then((content: string) => {
        if (!content) {
          const fallback = t('setting.log.no-file', 'No log file found.')
          setLogFileContent((prev) => (prev === fallback ? prev : fallback))
          setLogFileExist(false)
          return
        }
        setLogFileContent((prev) => (prev === content ? prev : content))
        setLogFileExist(true)
      })
      .catch(() => {
        setLogFileContent(
          t('setting.log.error', 'Internal error reading log file')
        )
        setLogFileExist(false)
      })
      .finally(() => {
        isFetching.current = false
        setRefreshing(false)
      })
  }

  useEffect(() => {
    getLogContent()
    const interval = setInterval(() => {
      getLogContent()
    }, 1000)
    return () => clearInterval(interval)
  }, [showLogOf])

  function showLogFileInFolder() {
    window.api.showLogFileInFolder(showLogOf)
  }

  const descriptiveLogFileName = useMemo(() => {
    if (!showLogOf.runner)
      return t('setting.log.descriptiveNames.heroic', 'General Heroic log')
    if (showLogOf.appName) {
      const gameTitle = installedGames.find(
        ({ app_name }) => app_name === showLogOf.appName
      )?.title
      return t(
        'setting.log.descriptiveNames.game-log',
        'Game log of {{gameTitle}}',
        { gameTitle }
      )
    }
    if (showLogOf.runner === 'legendary')
      return t(
        'setting.log.descriptiveNames.legendary',
        'Epic Games / Legendary log'
      )
    if (showLogOf.runner === 'gog')
      return t('setting.log.descriptiveNames.gog', 'GOG log')
    if (showLogOf.runner === 'nile')
      return t('setting.log.descriptiveNames.nile', 'Amazon / Nile log')
    if (showLogOf.runner === 'zoom')
      return t('setting.log.descriptiveNames.zoom', 'Zoom log')
    if (showLogOf.runner === 'itchio')
      return t('setting.log.descriptiveNames.itchio', 'itch.io log')
    if (showLogOf.runner === 'steam')
      return t('setting.log.descriptiveNames.steam', 'Steam / Aurelia log')
    if (showLogOf.runner === 'humble-bundle')
      return t('setting.log.descriptiveNames.humble', 'Humble Bundle log')
    return ''
  }, [showLogOf, installedGames, t])

  const logFilesToShow = useMemo(() => {
    const baseFiles: { title: string; args: GetLogFileArgs }[] = [
      { title: 'Heroic', args: {} },
      { title: 'Epic/Legendary', args: { runner: 'legendary' } },
      { title: 'GOG', args: { runner: 'gog' } },
      { title: 'Amazon/Nile', args: { runner: 'nile' } },
      { title: 'Humble Bundle', args: { runner: 'humble-bundle' } }
    ]
    if (zoom.username) {
      baseFiles.push({ title: 'Zoom', args: { runner: 'zoom' } })
    }
    if (itchio.username) {
      baseFiles.push({ title: 'itch.io', args: { runner: 'itchio' } })
    }
    if (steam.enabled) {
      baseFiles.push({ title: 'Steam/Aurelia', args: { runner: 'steam' } })
    }
    const logsForInstalledGames = installedGames.map((game) => ({
      title: game.overrides?.title || game.title,
      args: {
        appName: game.app_name,
        runner: game.runner
      }
    }))
    return baseFiles.concat(logsForInstalledGames)
  }, [installedGames, zoom.username, itchio.username, steam.enabled])

  return (
    <SettingsCard
      glyph={LifeBuoy}
      title={t('setting.log.instructions_title', 'How to report a problem?')}
      description={t(
        'setting.log.instructions',
        'Join our Discord and look for the "#-support" section. Read the pinned "Read Me First | Frequently Asked Questions" thread and follow the instructions to share these logs and any relevant information about your problem.'
      )}
      className="logSettingsCard"
    >
      <div
        className={classNames('logs-wrapper', {
          'game-log': !isInSettingsMenu
        })}
      >
        {isInSettingsMenu && (
          <span className="log-buttongroup">
            {logFilesToShow.map(({ title, args }, i) => {
              const isSelected =
                args.appName === showLogOf.appName &&
                args.runner === showLogOf.runner
              return (
                <button
                  type="button"
                  key={i}
                  className={`log-buttons ${isSelected ? 'log-choosen' : ''}`}
                  onClick={() => {
                    setRefreshing(true)
                    setShowLogOf(args)
                  }}
                  title={title}
                >
                  {title}
                </button>
              )
            })}
          </span>
        )}

        {refreshing ? (
          <span className="setting log-box">
            <UpdateComponent />
          </span>
        ) : (
          <LogBox
            logFileContent={logFileContent}
            wrapLines={wrapLines}
            showWrapToggle={logFileExist}
            onToggleWrap={() => setWrapLines((prev) => !prev)}
          />
        )}
      </div>
      <span className="footerFlex">
        {logFileExist && (
          <>
            <Button
              variant="ghost"
              icon={<Icon glyph={FolderOpen} size="md" />}
              onClick={showLogFileInFolder}
              title={t('setting.log.show-in-folder', 'Show log file in folder')}
            >
              {t('setting.log.show-in-folder', 'Show log file in folder')}
            </Button>
            <Button
              variant="ghost"
              icon={<Icon glyph={Upload} size="md" />}
              onClick={() => {
                setUploadLogFileProps({
                  logFileArgs: showLogOf,
                  name: descriptiveLogFileName
                })
              }}
              title={t('setting.log.upload.button', 'Upload log file')}
            >
              {t('setting.log.upload.button', 'Upload log file')}
            </Button>
            <Button
              variant="ghost"
              icon={<FontAwesomeIcon icon={faDiscord} />}
              onClick={openDiscordLink}
              title={t('setting.log.join-heroic-discord', 'Join our Discord')}
            >
              {t('setting.log.join-heroic-discord', 'Join our Discord')}
            </Button>
          </>
        )}
        {isInSettingsMenu && (
          <>
            <Button
              variant="ghost"
              icon={<Icon glyph={Cloud} size="md" />}
              onClick={() =>
                useGlobalState.setState({ showUploadedLogFileList: true })
              }
              title={t('setting.log.show-uploads', 'Show uploaded log files')}
            >
              {t('setting.log.show-uploads', 'Show uploaded log files')}
            </Button>
          </>
        )}
      </span>
    </SettingsCard>
  )
}
