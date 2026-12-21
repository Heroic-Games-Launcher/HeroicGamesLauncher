import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { GameInfo } from 'common/types'
import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import { GamesSettings } from '../../sections'
import SettingsContext from '../../SettingsContext'
import useSettingsContext from 'frontend/hooks/useSettingsContext'
import LogSettings from '../../sections/LogSettings'
import './index.scss'
import { useTranslation } from 'react-i18next'
import { SettingsContextType } from 'frontend/types'
import CategorySettings from '../../sections/CategorySettings'
import useGlobalState from 'frontend/state/GlobalStateV2'
import ContextProvider from 'frontend/state/ContextProvider'

export type GameSettingsModalType = 'settings' | 'log' | 'category'

type Props = {
  gameInfo: GameInfo
  type: GameSettingsModalType
  tab?: string
}

function SettingsModal({ gameInfo, type, tab }: Props) {
  const { t } = useTranslation()
  const { closeSettingsModal } = useGlobalState.keys('closeSettingsModal')
  const { showDialogModal } = useContext(ContextProvider)
  const dirtyRef = useRef(false)

  const { app_name: appName, runner, title, overrides } = gameInfo
  const [currentTitle, setCurrentTitle] = useState(overrides?.title || title)

  useEffect(() => {
    setCurrentTitle(overrides?.title || title)
  }, [title, appName, overrides?.title])

  useEffect(() => {
    dirtyRef.current = false
  }, [appName])

  const handleEditDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty
  }, [])

  const handleEditTitleSaved = useCallback((newTitle: string) => {
    setCurrentTitle(newTitle)
  }, [])

  const returnFocusFallback = useCallback(() => {
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.gameCard[data-app-name], .gameListItem[data-app-name]'
      )
    )
    const card =
      cards.find(
        (element) =>
          element.dataset.appName === appName &&
          element.getAttribute('data-invisible') !== 'true'
      ) ?? cards.find((element) => element.dataset.appName === appName)
    if (card) {
      const focusable = card.querySelector<HTMLElement>(
        'a[href], button:not([disabled])'
      )
      if (focusable) return focusable
    }
    return (
      document.querySelector<HTMLElement>('.settingsIcon') ??
      document.querySelector<HTMLElement>('.game-actions .toggle') ??
      null
    )
  }, [appName])

  const handleClose = useCallback(() => {
    if (dirtyRef.current) {
      showDialogModal({
        title: t('settings.edit.unsavedTitle', 'Discard unsaved changes?'),
        message: t(
          'settings.edit.unsavedMessage',
          'Your changes to {{title}} have not been saved.',
          { title: currentTitle }
        ),
        type: 'MESSAGE',
        buttons: [
          {
            text: t('settings.edit.keepEditing', 'Keep editing'),
            variant: 'primary'
          },
          {
            text: t('settings.edit.discard', 'Discard changes'),
            variant: 'dangerSubtle',
            onClick: () => {
              dirtyRef.current = false
              closeSettingsModal()
            }
          }
        ]
      })
      return false
    }
    closeSettingsModal()
    return true
  }, [closeSettingsModal, currentTitle, showDialogModal, t])

  // create setting context functions
  const contextValues: SettingsContextType | null = useSettingsContext({
    appName,
    gameInfo,
    runner
  })

  const titleType = useMemo(() => {
    const titleTypeLiterals = {
      settings: t('game.settings', 'Game settings'),
      log: t('settings.navbar.log', 'Log'),
      category: t('settings.navbar.categories', 'Categories')
    }

    return titleTypeLiterals[type]
  }, [type, t])

  if (!contextValues) {
    return null
  }

  return (
    <Modal
      onClose={handleClose}
      restoreFocusFallback={returnFocusFallback}
      showCloseButton
      size="lg"
      fullHeight={type === 'settings'}
    >
      <ModalHeader>
        <span className="settingsModal__title">{titleType}</span>
        <span className="settingsModal__subtitle">{currentTitle}</span>
      </ModalHeader>
      <ModalContent className="settingsDialogContent">
        <SettingsContext.Provider value={contextValues}>
          {type === 'settings' && (
            <GamesSettings
              initialTab={tab}
              onEditDirtyChange={handleEditDirtyChange}
              onEditTitleSaved={handleEditTitleSaved}
            />
          )}
          {type === 'log' && <LogSettings />}
          {type === 'category' && <CategorySettings />}
        </SettingsContext.Provider>
      </ModalContent>
    </Modal>
  )
}

export function SettingsModalWrapper() {
  const { settingsModalProps } = useGlobalState.keys('settingsModalProps')

  if (!settingsModalProps.isOpen) {
    return <></>
  }

  return <SettingsModal {...settingsModalProps} />
}
