import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import { useTranslation } from 'react-i18next'
import { useAwaited } from '../../../hooks/useAwaited'

interface GameChangeLogProps {
  title: string
  changelog: string
  backdropClick: () => void
}

export default function GameChangeLog({
  title,
  changelog,
  backdropClick
}: GameChangeLogProps) {
  const { t } = useTranslation('gamepage')
  const sanitizedChangelog = useAwaited(window.api.sanitizeHtml, changelog)

  if (!sanitizedChangelog) return <></>

  return (
    <Modal showCloseButton onClose={backdropClick}>
      <ModalHeader>
        {t('game.changelogFor', 'Changelog for {{gameTitle}}', {
          gameTitle: title
        })}
      </ModalHeader>
      <ModalContent className="changelogModalContent">
        <div
          dangerouslySetInnerHTML={{ __html: sanitizedChangelog }}
          className={'gameChangeLog'}
        />
      </ModalContent>
    </Modal>
  )
}
