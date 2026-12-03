import { useTranslation } from 'react-i18next'
import Button from 'frontend/components/UI/Button'
import {
  Modal,
  ModalContent,
  ModalFooter,
  ModalHeader
} from 'frontend/components/UI/Modal'
import {
  closeStoreStatusWarning,
  useStoreStatusWarning
} from 'frontend/state/StoreStatusWarning'
import './index.css'

/**
 * Warning before using abandoned games
 */
export default function StoreStatusWarning() {
  const { t } = useTranslation('gamepage')
  const gameInfo = useStoreStatusWarning((state) => state.gameInfo)

  if (!gameInfo) return null

  const text =
    gameInfo.storeStatus === 'removed'
      ? t(
          'store_status_warning.removed',
          '{{title}} has been removed from Steam.\n\nOnline features may not work, and the game itself may not run.',
          { title: gameInfo.title }
        )
      : t(
          'store_status_warning.delisted',
          '{{title}} has been delisted from Steam.\n\nIt should still run, but it may not get updates anymore.',
          { title: gameInfo.title }
        )

  return (
    <Modal
      key={`${gameInfo.runner}_${gameInfo.app_name}`}
      size="sm"
      onClose={() => closeStoreStatusWarning(false)}
    >
      <ModalHeader>{t('store_status_warning.title', 'Attention')}</ModalHeader>
      <ModalContent>
        <p className="storeStatusWarning__text">{text}</p>
      </ModalContent>
      <ModalFooter>
        <Button
          variant="secondary"
          onClick={() => closeStoreStatusWarning(false)}
        >
          {t('store_status_warning.cancel', 'Cancel')}
        </Button>
        <Button variant="primary" onClick={() => closeStoreStatusWarning(true)}>
          {t('store_status_warning.agree', 'I Agree')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
