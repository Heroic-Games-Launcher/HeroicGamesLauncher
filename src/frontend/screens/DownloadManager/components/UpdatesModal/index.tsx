import './index.css'
import { useContext, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import type { DMQueueElement, DownloadManagerState } from 'common/types'
import { Badge, Button, Icon } from 'frontend/components/UI'
import {
  Modal,
  ModalContent,
  ModalFooter,
  ModalHeader
} from 'frontend/components/UI/Modal'
import ContextProvider from 'frontend/state/ContextProvider'
import { getInstallInfo } from 'frontend/helpers'
import { updateGame } from 'frontend/helpers/library'
import { getIntlLocale } from 'frontend/helpers/intlLocale'
import {
  buildUpdateRows,
  getRowSizeBytes,
  getUpdateSizeKey,
  isActionableRow,
  validUpdateSizeBytes,
  type StartedUpdate,
  type UpdateRow
} from '../../updates'
import UpdateRowItem from './UpdateRow'
import type { TFunction } from 'i18next'

interface Props {
  queueElements: DMQueueElement[]
  queueState: DownloadManagerState
  finished: DMQueueElement[]
  onClose: () => void
}

function announceQueued(t: TFunction, title: string) {
  return t(
    'download-manager.updates.announce.queued',
    '{{title}} added to the Downloads queue',
    { title }
  )
}

function announceAllQueued(t: TFunction, count: number) {
  return t('download-manager.updates.announce.allQueued', {
    count,
    defaultValue_one: '{{count}} game added to the Downloads queue',
    defaultValue_other: '{{count}} games added to the Downloads queue'
  })
}

export default function UpdatesModal({
  queueElements,
  queueState,
  finished,
  onClose
}: Props) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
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

  const [startedUpdates, setStartedUpdates] = useState<
    Record<string, StartedUpdate>
  >({})
  const startedRef = useRef<Record<string, StartedUpdate>>({})
  const [pendingActions, setPendingActions] = useState<Set<string>>(new Set())
  const [isBulkRunning, setIsBulkRunning] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const mountedRef = useRef(true)
  const closedRef = useRef(false)
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const rowRefs = useRef<Record<string, HTMLLIElement | null>>({})
  const [sizeByKey, setSizeByKey] = useState<Record<string, number>>({})
  const sizeByKeyRef = useRef<Record<string, number>>({})
  const [checkingSizeKeys, setCheckingSizeKeys] = useState<Set<string>>(
    new Set()
  )
  const checkingSizeRef = useRef<Set<string>>(new Set())
  const [sizeFocusKey, setSizeFocusKey] = useState<string | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const rows = buildUpdateRows({
    gameUpdates,
    libraries: [
      epic.library,
      gog.library,
      amazon.library,
      itchio.library,
      zoom.library,
      steam.library,
      humbleBundle.library
    ],
    queueElements,
    queueState,
    libraryStatus,
    startedUpdates,
    finished,
    locale: getIntlLocale(i18n?.language)
  })
  const actionableRows = rows.filter(isActionableRow)
  const actionableCount = actionableRows.length

  useEffect(() => {
    const knownSizes = rows.flatMap((row) => {
      const size = row.queueElement?.params?.sizeBytes
      return validUpdateSizeBytes(size)
        ? [[getUpdateSizeKey(row.game), size] as const]
        : []
    })
    if (knownSizes.length === 0) return
    const current = sizeByKeyRef.current
    if (knownSizes.every(([key, size]) => current[key] === size)) return
    const next = { ...current }
    for (const [key, size] of knownSizes) next[key] = size
    sizeByKeyRef.current = next
    setSizeByKey(next)
  }, [rows])

  const updateStarted = (key: string, value: StartedUpdate | undefined) => {
    const next = { ...startedRef.current }
    if (value) next[key] = value
    else delete next[key]
    startedRef.current = next
    if (mountedRef.current) setStartedUpdates(next)
  }

  const setPending = (key: string, pending: boolean) => {
    if (!mountedRef.current) return
    setPendingActions((previous) => {
      const next = new Set(previous)
      if (pending) next.add(key)
      else next.delete(key)
      return next
    })
  }

  useEffect(() => {
    if (pendingActions.size === 0) return
    const actionableKeys = new Set(
      rows.filter(isActionableRow).map((row) => row.key)
    )
    let hasStale = false
    pendingActions.forEach((key) => {
      if (!actionableKeys.has(key)) hasStale = true
    })
    if (!hasStale) return
    setPendingActions((previous) => {
      const next = new Set(previous)
      previous.forEach((key) => {
        if (!actionableKeys.has(key)) next.delete(key)
      })
      return next
    })
  }, [rows, pendingActions])

  useEffect(() => {
    if (closedRef.current) return
    if (actionableCount > 0) return
    closedRef.current = true
    onClose()
  }, [actionableCount, onClose])

  const runUpdate = async (row: UpdateRow) => {
    const previous = startedRef.current[row.key]
    const started: StartedUpdate = {
      game: row.game,
      startedAt: Date.now(),
      pending: true
    }
    updateStarted(row.key, started)
    try {
      await updateGame({
        appName: row.game.app_name,
        runner: row.game.runner,
        gameInfo: row.game
      })
      updateStarted(row.key, { ...started, pending: false })
      setPending(row.key, false)
      if (mountedRef.current) {
        setAnnouncement(announceQueued(t, row.title))
      }
    } catch {
      updateStarted(row.key, previous)
      setPending(row.key, false)
    }
  }

  useEffect(() => {
    if (!sizeFocusKey) return
    setSizeFocusKey(null)
    const rowIndex = rows.findIndex((row) => row.key === sizeFocusKey)
    const currentRow = rowIndex >= 0 ? rows[rowIndex] : undefined
    const currentActionable =
      currentRow &&
      isActionableRow(currentRow) &&
      !pendingActions.has(currentRow.key)
        ? currentRow
        : undefined
    const nextActionable =
      rowIndex >= 0
        ? [...rows.slice(rowIndex + 1), ...rows.slice(0, rowIndex)].find(
            (row) => isActionableRow(row) && !pendingActions.has(row.key)
          )
        : undefined
    const target = currentActionable ?? nextActionable
    if (target) buttonRefs.current[target.key]?.focus()
  }, [sizeFocusKey, rows, pendingActions])

  const requestSize = async (row: UpdateRow) => {
    const game = row.game
    const sizeKey = getUpdateSizeKey(game)
    if (checkingSizeRef.current.has(sizeKey)) return
    if (validUpdateSizeBytes(sizeByKeyRef.current[sizeKey])) return

    checkingSizeRef.current.add(sizeKey)
    if (mountedRef.current) {
      setCheckingSizeKeys((previous) => new Set(previous).add(sizeKey))
    }
    try {
      const installInfo = await getInstallInfo(
        game.app_name,
        game.runner,
        game.install.platform ?? 'Windows'
      )
      const size = installInfo?.manifest?.download_size
      if (mountedRef.current && validUpdateSizeBytes(size)) {
        const next = { ...sizeByKeyRef.current, [sizeKey]: size }
        sizeByKeyRef.current = next
        setSizeByKey(next)
        const rowElement = rowRefs.current[row.key]
        if (rowElement?.contains(document.activeElement)) {
          setSizeFocusKey(row.key)
        }
      }
    } catch {
      // A failed lookup silently returns the row to "Estimate Size" for retry.
    } finally {
      checkingSizeRef.current.delete(sizeKey)
      if (mountedRef.current) {
        setCheckingSizeKeys((previous) => {
          const next = new Set(previous)
          next.delete(sizeKey)
          return next
        })
      }
    }
  }

  const handleIndividualUpdate = (row: UpdateRow) => {
    if (isBulkRunning || pendingActions.has(row.key)) return

    const index = actionableRows.findIndex((item) => item.key === row.key)
    const focusTarget =
      actionableRows
        .slice(index + 1)
        .find((item) => !pendingActions.has(item.key)) ??
      actionableRows
        .slice(0, index)
        .reverse()
        .find((item) => !pendingActions.has(item.key))
    if (focusTarget) {
      buttonRefs.current[focusTarget.key]?.focus()
    }

    setPending(row.key, true)
    void runUpdate(row)
  }

  const handleUpdateAll = async () => {
    if (isBulkRunning) return
    const targets = actionableRows
    if (targets.length === 0) return

    setIsBulkRunning(true)
    setAnnouncement(announceAllQueued(t, targets.length))
    let queued = 0

    for (const row of targets) {
      const previous = startedRef.current[row.key]
      const started: StartedUpdate = {
        game: row.game,
        startedAt: Date.now(),
        pending: true
      }
      updateStarted(row.key, started)
      try {
        await updateGame({
          appName: row.game.app_name,
          runner: row.game.runner,
          gameInfo: row.game
        })
        updateStarted(row.key, { ...started, pending: false })
        queued += 1
      } catch {
        updateStarted(row.key, previous)
      }
    }

    if (mountedRef.current) {
      if (queued !== targets.length) {
        setAnnouncement(queued > 0 ? announceAllQueued(t, queued) : '')
      }
      setIsBulkRunning(false)
    }
  }

  const countLabel = t('download-manager.updates.modal.count', {
    count: rows.length,
    defaultValue_one: '{{count}} game',
    defaultValue_other: '{{count}} games'
  })

  return (
    <Modal
      size="md"
      showCloseButton
      className="UpdatesModal"
      ariaLabelledBy={titleId}
      onClose={onClose}
    >
      <ModalHeader
        id={titleId}
        meta={<Badge variant="neutral">{countLabel}</Badge>}
      >
        {t('download-manager.updates.modal.title', 'Updates available')}
      </ModalHeader>
      <ModalContent className="UpdatesModal__content">
        <ul className="UpdatesModal__list">
          {rows.map((row) => (
            <UpdateRowItem
              key={row.key}
              row={row}
              sizeBytes={getRowSizeBytes(row, sizeByKey)}
              isCheckingSize={checkingSizeKeys.has(getUpdateSizeKey(row.game))}
              isBulkRunning={isBulkRunning}
              isPending={pendingActions.has(row.key)}
              onUpdate={handleIndividualUpdate}
              onRequestSize={() => void requestSize(row)}
              registerButton={(key, element) => {
                buttonRefs.current[key] = element
              }}
              registerRow={(key, element) => {
                rowRefs.current[key] = element
              }}
            />
          ))}
        </ul>
      </ModalContent>
      <ModalFooter className="UpdatesModal__footer">
        <Button variant="ghost" size="md" onClick={onClose}>
          {t('button.close', 'Close')}
        </Button>
        <Button
          variant="primary"
          size="md"
          icon={<Icon glyph={RefreshCw} size="md" />}
          disabled={isBulkRunning}
          aria-busy={isBulkRunning ? 'true' : undefined}
          onClick={() => void handleUpdateAll()}
        >
          {t('download-manager.updates.modal.updateAll', 'Update all')}
        </Button>
      </ModalFooter>
      <div role="status" className="UpdatesModal__live">
        {announcement}
      </div>
    </Modal>
  )
}
