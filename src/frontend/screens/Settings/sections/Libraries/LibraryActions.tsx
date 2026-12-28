import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, Trash2 } from 'lucide-react'

import { Alert, Button, Icon, TextInputField } from 'frontend/components/UI'
import {
  Modal,
  ModalContent,
  ModalFooter,
  ModalHeader
} from 'frontend/components/UI/Modal'

import type { LibraryInfo } from 'backend/libraries/types'

interface RenameDialogProps {
  close: () => void
  path: string
  info: LibraryInfo
}

const RenameDialog = React.memo(function RenameDialog({
  close,
  path,
  info
}: RenameDialogProps) {
  const { t } = useTranslation()
  const [tempName, setTempName] = useState(info.name)

  useEffect(() => {
    setTempName(info.name)
  }, [info.name])

  const changeLibraryName = useCallback(async () => {
    const success = await window.api.libraries.rename(path, tempName)
    if (success) close()
  }, [path, tempName, close])

  return (
    <Modal showCloseButton onClose={close} size="sm">
      <ModalHeader>
        {t('settings.libraries.renameDialog.title', 'Rename library')}
      </ModalHeader>
      <ModalContent>
        <TextInputField
          htmlId="library-name"
          label={t(
            'settings.libraries.renameDialog.nameLabel',
            'New library name'
          )}
          value={tempName}
          onChange={setTempName}
        />
      </ModalContent>
      <ModalFooter>
        <Button variant="secondary" onClick={close}>
          {t('settings.libraries.renameDialog.cancelButton', 'Cancel')}
        </Button>
        <Button
          variant="primary"
          disabled={!tempName}
          onClick={changeLibraryName}
        >
          {t('settings.libraries.renameDialog.saveButton', 'Save')}
        </Button>
      </ModalFooter>
    </Modal>
  )
})

interface DeleteDialogProps {
  close: () => void
  path: string
  info: LibraryInfo | false
  onDelete?: () => void
}

const DeleteDialog = React.memo(function DeleteDialog({
  close,
  path,
  info,
  onDelete
}: DeleteDialogProps) {
  const { t } = useTranslation()

  const deleteLibrary = useCallback(async () => {
    const success = await window.api.libraries.delete(path)
    if (success) {
      close()
      if (onDelete) onDelete()
    }
  }, [path, close, onDelete])

  const [cantDeleteTitle, cantDeleteMessage] = useMemo(():
    | [string, string]
    | [undefined, undefined] => {
    if (info && !info.removable)
      return [
        t(
          'settings.libraries.deleteDialog.cantDeleteDefaultLibraryHeader',
          "Library isn't removable"
        ),
        t(
          'settings.libraries.deleteDialog.cantDeleteDefaultLibraryMessage',
          'This library was automatically added by Heroic. It cannot be deleted.'
        )
      ]

    if (info && info.games.length)
      return [
        t(
          'settings.libraries.deleteDialog.cantDeleteNonEmptyLibraryHeader',
          'Library not empty'
        ),
        t(
          'settings.libraries.deleteDialog.cantDeleteNonEmptyLibraryMessage',
          'This library cannot be deleted as it still contains {{numGames}} game(s). Move them to other libraries or uninstall them first.',
          { numGames: info.games.length }
        )
      ]

    return [undefined, undefined]
  }, [info, t])

  if (cantDeleteTitle && cantDeleteMessage)
    return (
      <Modal showCloseButton onClose={close} size="sm">
        <ModalHeader>{cantDeleteTitle}</ModalHeader>
        <ModalContent>{cantDeleteMessage}</ModalContent>
        <ModalFooter>
          <Button onClick={close}>{t('box.close', 'Close')}</Button>
        </ModalFooter>
      </Modal>
    )

  return (
    <Modal showCloseButton onClose={close} size="sm" tone="destructive">
      <ModalHeader>
        {t('settings.libraries.deleteDialog.title', 'Delete library')}
      </ModalHeader>
      <ModalContent>
        {!info && (
          <Alert variant="warning">
            {t(
              'settings.libraries.deleteDialog.noInfoWarning',
              'This library could not be loaded. It might be located in an inaccessible location (removable drive?) or has otherwise become corrupted. Deleting this library will not erase any data, but deleting and re-adding it will likely not resolve this issue.'
            )}
          </Alert>
        )}
        {t(
          'settings.libraries.deleteDialog.content',
          'Are you sure you want to delete the library "{{libraryName}}"?',
          { libraryName: info ? info.name : path }
        )}
      </ModalContent>
      <ModalFooter>
        <Button variant="dangerSubtle" onClick={deleteLibrary}>
          {t('settings.libraries.deleteDialog.confirmButton', 'Yes')}
        </Button>
        <Button variant="secondary" onClick={close}>
          {t('settings.libraries.deleteDialog.cancelButton', 'No')}
        </Button>
      </ModalFooter>
    </Modal>
  )
})

interface Props {
  path: string
  info: LibraryInfo | false
  resetLibrarySelector?: () => void
}

export default React.memo(function LibraryActions({
  path,
  info,
  resetLibrarySelector
}: Props) {
  const { t } = useTranslation()

  const [showRenameDialog, setShowRenameDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={!info}
        icon={<Icon glyph={Pencil} size="md" />}
        onClick={() => setShowRenameDialog(true)}
      >
        {t('settings.libraries.renameButton', 'Rename')}
      </Button>
      <Button
        variant="dangerSubtle"
        size="sm"
        icon={<Icon glyph={Trash2} size="md" />}
        onClick={() => setShowDeleteDialog(true)}
      >
        {t('settings.libraries.removeButton', 'Remove')}
      </Button>
      {info && showRenameDialog && (
        <RenameDialog
          close={() => setShowRenameDialog(false)}
          path={path}
          info={info}
        />
      )}
      {showDeleteDialog && (
        <DeleteDialog
          close={() => setShowDeleteDialog(false)}
          path={path}
          info={info}
          onDelete={resetLibrarySelector}
        />
      )}
    </>
  )
})
