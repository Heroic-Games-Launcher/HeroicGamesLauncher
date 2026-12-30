import './index.css'

import React, {
  DragEvent,
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react'
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'
import { CircleCheck, Download, Inbox, ListOrdered, Trash2 } from 'lucide-react'
import { DMQueueElement, DownloadManagerState } from 'common/types'
import {
  Badge,
  Button,
  EmptyState,
  Icon,
  PageHeader,
  Panel,
  SettingsCard,
  UpdateComponent
} from 'frontend/components/UI'
import ProgressHeader from './components/ProgressHeader'
import DownloadManagerHeader from './DownloadManagerHeader'
import { downloadManagerStore } from 'frontend/helpers/electronStores'
import { DMQueue } from 'frontend/types'
import DownloadManagerItem from './components/DownloadManagerItem'
import DownloadLimit from './components/DownloadLimit'
import UpdatesBanner from './components/UpdatesBanner'
import UpdatesModal from './components/UpdatesModal'

import { hasHelp } from 'frontend/hooks/hasHelp'

function getDropSide(event: DragEvent<HTMLDivElement>): 'above' | 'below' {
  const rect = event.currentTarget.getBoundingClientRect()
  return event.clientY < rect.top + rect.height / 2 ? 'above' : 'below'
}

export default React.memo(function DownloadManager(): JSX.Element | null {
  const { t } = useTranslation()
  const [refreshing, setRefreshing] = useState(false)
  const [state, setState] = useState<DownloadManagerState>('idle')
  const [plannendElements, setPlannendElements] = useState<DMQueueElement[]>([])
  const [currentElement, setCurrentElement] = useState<DMQueueElement>()
  const [finishedElem, setFinishedElem] = useState<DMQueueElement[]>()
  const [showUpdatesModal, setShowUpdatesModal] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const hadUpdatesModalRef = useRef(false)
  const [draggedAppName, setDraggedAppName] = useState<string>()
  const [dropTarget, setDropTarget] = useState<{
    appName: string
    side: 'above' | 'below'
  }>()
  const draggedAppNameRef = useRef<string>()

  hasHelp(
    'downloadManager',
    t('help.title.downloadManager', 'Download manager'),
    <p>
      {t('help.content.downloadManager', 'Shows current and past downloads.')}
    </p>
  )

  useEffect(() => {
    setRefreshing(true)
    window.api.getDMQueueInformation().then(({ elements, state }: DMQueue) => {
      setCurrentElement(elements[0])
      setPlannendElements([...elements.slice(1)])
      setRefreshing(false)
      setState(state)
    })

    const removeHandleDMQueueInformation = window.api.handleDMQueueInformation(
      (
        e: Electron.IpcRendererEvent,
        elements: DMQueueElement[],
        state: DownloadManagerState
      ) => {
        if (elements) {
          setCurrentElement(elements[0])
          setPlannendElements([...elements.slice(1)])
          setState(state)
        }
      }
    )

    return () => {
      removeHandleDMQueueInformation()
    }
  }, [])

  useEffect(() => {
    window.api.getDMQueueInformation().then(({ finished }: DMQueue) => {
      setFinishedElem(finished)
    })
  }, [plannendElements.length, currentElement?.params.appName])

  useEffect(() => {
    if (showUpdatesModal) {
      hadUpdatesModalRef.current = true
      return
    }
    if (!hadUpdatesModalRef.current) return
    hadUpdatesModalRef.current = false
    if (document.activeElement && document.activeElement !== document.body) {
      return
    }
    const heading =
      rootRef.current?.querySelector<HTMLElement>('.PageHeader__title')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }, [showUpdatesModal])

  const closeUpdatesModal = useCallback(() => {
    setShowUpdatesModal(false)
  }, [])

  if (refreshing) {
    return <UpdateComponent />
  }

  const handleClearList = () => {
    setFinishedElem([])
    downloadManagerStore.set('finished', [])
  }

  const handleClearItem = (appName: string) => {
    const filteredFinishedElem = finishedElem?.filter(
      (e) => e.params.appName !== appName
    )
    setFinishedElem(filteredFinishedElem)
    downloadManagerStore.set(
      'finished',
      filteredFinishedElem ? filteredFinishedElem : []
    )
  }

  const doneElements =
    (finishedElem?.length &&
      finishedElem.sort((a, b) => {
        // Sort by endTime
        return b.endTime - a.endTime
      })) ||
    []

  const finishDrag = () => {
    draggedAppNameRef.current = undefined
    setDraggedAppName(undefined)
    setDropTarget(undefined)
  }

  const reorderProps = (el: DMQueueElement, index: number) => {
    const appName = el.params.appName
    const previous = plannendElements[index - 1]
    const next = plannendElements[index + 1]

    return {
      dragging: draggedAppName === appName,
      dropSide: dropTarget?.appName === appName ? dropTarget.side : null,
      canMoveUp: Boolean(previous),
      canMoveDown: Boolean(next),
      onMove: (direction: 'up' | 'down') => {
        const target = direction === 'up' ? previous : next
        if (!target) return
        window.api.reorderDMQueueItem(
          appName,
          target.params.appName,
          direction === 'up' ? 'before' : 'after'
        )
      },
      onDragStart: (event: DragEvent<HTMLDivElement>) => {
        // #app cancels every drag to stop images/links from being dragged.
        event.stopPropagation()
        draggedAppNameRef.current = appName
        setDraggedAppName(appName)
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', appName)
      },
      onDragEnter: (event: DragEvent<HTMLDivElement>) => {
        const dragged = draggedAppNameRef.current
        if (!dragged || dragged === appName) return
        event.preventDefault()
      },
      onDragOver: (event: DragEvent<HTMLDivElement>) => {
        const dragged = draggedAppNameRef.current
        if (!dragged || dragged === appName) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        const side = getDropSide(event)
        setDropTarget((current) =>
          current?.appName === appName && current.side === side
            ? current
            : { appName, side }
        )
      },
      onDrop: (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault()
        const dragged = draggedAppNameRef.current
        if (dragged && dragged !== appName) {
          window.api.reorderDMQueueItem(
            dragged,
            appName,
            getDropSide(event) === 'above' ? 'before' : 'after'
          )
        }
        finishDrag()
      },
      onDragEnd: finishDrag
    }
  }

  const queueElements = currentElement
    ? [currentElement, ...plannendElements]
    : plannendElements

  return (
    <div className="DownloadManager" ref={rootRef}>
      <div className="DownloadManager__wrapper">
        <PageHeader
          title={t('download-manager.title', 'Downloads')}
          description={t(
            'download-manager.pageSubtitle',
            'What is installing now, what comes next and what is already done'
          )}
        />
        <UpdatesBanner
          queueElements={queueElements}
          onViewUpdates={() => setShowUpdatesModal(true)}
        />
        <Panel
          tone="glass"
          padding="lg"
          className={classNames('DownloadManager__current', {
            'DownloadManager__current--idle': !currentElement
          })}
        >
          {currentElement ? (
            <>
              <DownloadManagerItem
                element={currentElement}
                current={true}
                state={state}
                variant="hero"
                extraAction={
                  currentElement.params.runner === 'steam' ? (
                    <DownloadLimit />
                  ) : undefined
                }
              />
              <ProgressHeader
                state={state}
                appName={currentElement.params.appName}
                runner={currentElement.params.runner}
              />
            </>
          ) : (
            <EmptyState
              glyph={Download}
              title={t('queue.label.empty', 'Nothing to download')}
              description={t(
                'download-manager.empty.current',
                'Games you install or update show their progress here.'
              )}
            />
          )}
        </Panel>

        {/* with nothing downloading and nothing queued the hero already says
            the queue is empty, so the section would only repeat it */}
        {(currentElement || plannendElements.length > 0) && (
          <SettingsCard
            title={t('queue.label.queued', 'Queued')}
            glyph={ListOrdered}
            meta={<Badge>{plannendElements.length}</Badge>}
            className="DownloadManager__section"
          >
            {plannendElements.length > 0 ? (
              <div
                className="DownloadList"
                onDragLeave={(event) => {
                  if (
                    !event.currentTarget.contains(
                      event.relatedTarget as Node | null
                    )
                  ) {
                    setDropTarget(undefined)
                  }
                }}
              >
                <DownloadManagerHeader time="queued" />
                {plannendElements.map((el, index) => (
                  <DownloadManagerItem
                    key={`${el.params.runner}-${el.params.appName}`}
                    element={el}
                    current={false}
                    position={index + 1}
                    reorder={reorderProps(el, index)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                glyph={Inbox}
                title={t(
                  'download-manager.empty.queue.title',
                  'Queue is empty'
                )}
                description={t(
                  'download-manager.empty.queue.description',
                  'Downloads you start while another one is running wait here.'
                )}
              />
            )}
          </SettingsCard>
        )}

        {!!doneElements.length && (
          <SettingsCard
            title={t('queue.label.finished', 'Completed')}
            glyph={CircleCheck}
            meta={<Badge>{doneElements.length}</Badge>}
            actions={
              <Button
                variant="ghost"
                size="sm"
                icon={<Icon glyph={Trash2} size="md" />}
                onClick={() => handleClearList()}
              >
                {t('queue.label.clear', 'Clear list')}
              </Button>
            }
            className="DownloadManager__section"
          >
            <div className="DownloadList DownloadList--finished">
              <DownloadManagerHeader time="finished" />
              {doneElements.map((el) => (
                <DownloadManagerItem
                  key={`${el.params.appName}-${el.endTime}`}
                  element={el}
                  current={false}
                  handleClearItem={handleClearItem}
                  showStatusColumn
                />
              ))}
            </div>
          </SettingsCard>
        )}
      </div>
      {showUpdatesModal && (
        <UpdatesModal
          queueElements={queueElements}
          queueState={state}
          finished={finishedElem ?? []}
          onClose={closeUpdatesModal}
        />
      )}
    </div>
  )
})
