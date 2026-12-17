import React, { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Modal, ModalContent, ModalFooter, ModalHeader } from '../Modal'
import Alert from '../Alert'
import Button from '../Button'
import PathSelectionBox from '../PathSelectionBox'
import TextInputField from '../TextInputField'

import './index.css'

import type { LibraryInfo } from 'backend/libraries/types'

interface Props {
  closed: boolean
  close: () => void
  onUserCancel?: () => void
}

export default React.memo(function LibraryCreationDialog({
  closed,
  close,
  onUserCancel
}: Props) {
  const { t } = useTranslation()
  const [path, setPath] = useState<string>('')
  const [name, setName] = useState<string>('')
  const [existingInfo, setExistingInfo] = useState<LibraryInfo>()
  const [failedToAdd, setFailedToAdd] = useState(false)

  const reset = useCallback(() => {
    setPath('')
    setName('')
    setExistingInfo(undefined)
    setFailedToAdd(false)
  }, [])

  const onClose = useCallback(() => {
    close()
    if (onUserCancel) onUserCancel()
    reset()
  }, [close, onUserCancel, reset])

  useEffect(() => {
    if (!path) return

    const folderName = path.split(/[/\\]/).at(-1)
    if (folderName) setName(folderName)

    void window.api.libraries.readInfoForPath(path).then((info) => {
      if (!info) return
      setName(info.name)
      setExistingInfo(info)
    })
  }, [path])

  const addLibrary = useCallback(async () => {
    const wasAdded = await window.api.libraries.add(path)
    if (wasAdded) {
      await window.api.libraries.rename(path, name)
      close()
      reset()
    } else setFailedToAdd(true)
  }, [path, name, close, reset])

  if (closed) return <></>

  return (
    <Modal onClose={onClose} showCloseButton size="sm">
      <ModalHeader>
        {t('settings.libraries.addDialog.header', 'Add Library')}
      </ModalHeader>
      <ModalContent>
        <div className="LibraryCreationDialog__fields">
          <PathSelectionBox
            htmlId="library-path"
            type="directory"
            label={t('settings.libraries.addDialog.pathLabel', 'Library path')}
            onPathChange={setPath}
            path={path}
            pathDialogTitle={t(
              'settings.libraries.addDialog.pathDialogTitle',
              'Select path for library'
            )}
          />
          <TextInputField
            htmlId="library-name"
            label={t('settings.libraries.addDialog.name', 'Library name')}
            value={name}
            onChange={setName}
          />

          {existingInfo && (
            <Alert variant="info">
              {t(
                'settings.library.addDialog.existingLibraryImport',
                'Your existing library containing {{numGames}} game(s) will be imported',
                { numGames: existingInfo.games.length }
              )}
            </Alert>
          )}

          {failedToAdd && (
            <Alert variant="error">
              {t(
                'settings.libraries.addDialog.failMessage',
                'Failed to add library. Make sure the provided path is writable'
              )}
            </Alert>
          )}
        </div>
      </ModalContent>

      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('settings.libraries.renameDialog.cancelButton', 'Cancel')}
        </Button>
        <Button
          variant="primary"
          onClick={addLibrary}
          disabled={!name || !path}
        >
          {t('settings.libraries.addDialog.addButtonLabel', 'Add')}
        </Button>
      </ModalFooter>
    </Modal>
  )
})
