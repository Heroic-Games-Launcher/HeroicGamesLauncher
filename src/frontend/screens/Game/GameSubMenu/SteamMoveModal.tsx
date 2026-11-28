import './SteamMoveModal.css'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Modal,
  ModalContent,
  ModalFooter,
  ModalHeader
} from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'
import { UpdateComponent } from 'frontend/components/UI'
import SteamLibrarySelector from 'frontend/screens/Library/components/InstallModal/DownloadDialog/SteamLibrarySelector'
import { SteamInstallLibrary } from 'common/types/steam'

interface SteamMoveModalProps {
  appName: string
  /** `<library>/steamapps/common/<dir>` of the installed game. */
  installPath?: string
  onClose: () => void
}

const unifySeparators = (path: string) =>
  path.replaceAll('\\', '/').replace(/\/+$/, '')

/** Whether the game at `installPath` lives in `library`. */
export function isInLibrary(installPath: string, library: string): boolean {
  return unifySeparators(installPath)
    .toLowerCase()
    .startsWith(`${unifySeparators(library).toLowerCase()}/steamapps/`)
}

/**
 * Moves a Steam game to another Steam library folder. Steam only knows games
 * inside its libraries, so the destination is picked from those instead of a
 * free-form folder browser.
 */
export default function SteamMoveModal({
  appName,
  installPath,
  onClose
}: SteamMoveModalProps) {
  const { t } = useTranslation('gamepage')
  const [libraries, setLibraries] = useState<SteamInstallLibrary[] | null>(null)
  const [destination, setDestination] = useState('')

  useEffect(() => {
    let cancelled = false
    void window.api.getSteamInstallLibraries().then((all) => {
      if (cancelled) return
      const others = installPath
        ? all.filter((lib) => !isInLibrary(installPath, lib.path))
        : all
      setLibraries(others)
      setDestination(others[0]?.path ?? '')
    })
    return () => {
      cancelled = true
    }
  }, [installPath])

  const onMove = () => {
    if (!destination) return
    // Progress and errors arrive through the game status, like other moves.
    void window.api.moveInstall({
      appName,
      path: destination,
      runner: 'steam'
    })
    onClose()
  }

  return (
    <Modal
      onClose={onClose}
      showCloseButton
      size="md"
      className="SteamMoveModal"
    >
      <ModalHeader>{t('box.move.title', 'Move Game Installation')}</ModalHeader>
      <ModalContent>
        {libraries === null ? (
          <UpdateComponent inline />
        ) : libraries.length === 0 ? (
          <p className="SteamMoveModal__text">
            {t(
              'box.move.steam-no-destination',
              'There is no other Steam library folder to move this game to. Add a drive in Steam first.'
            )}
          </p>
        ) : (
          <>
            <SteamLibrarySelector
              libraries={libraries}
              selectedPath={destination}
              onChange={setDestination}
              label={t(
                'box.move.steam-destination',
                'Destination (Steam library)'
              )}
            />
            <p className="SteamMoveModal__text">
              {t(
                'box.move.message',
                'This can take a long time, are you sure?'
              )}
              <br />
              {t(
                'box.move.steam-info',
                'Steam must be closed during the move.'
              )}
            </p>
          </>
        )}
      </ModalContent>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('box.cancel', { ns: 'translation', defaultValue: 'Cancel' })}
        </Button>
        <Button onClick={onMove} disabled={!destination}>
          {t('box.move.steam-confirm', 'Move')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
