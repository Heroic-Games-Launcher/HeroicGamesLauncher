import { useMemo } from 'react'
import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import { useTranslation } from 'react-i18next'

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
  // Backend already sanitized the changelog
  const changeLogHtml = useMemo(() => ({ __html: changelog }), [changelog])

  return (
    <Modal showCloseButton onClose={backdropClick}>
      <ModalHeader>
        {t('game.changelogFor', 'Changelog for {{gameTitle}}', {
          gameTitle: title
        })}
      </ModalHeader>
      <ModalContent className="changelogModalContent">
        <div
          dangerouslySetInnerHTML={changeLogHtml}
          className={'gameChangeLog'}
        />
      </ModalContent>
    </Modal>
  )
}
