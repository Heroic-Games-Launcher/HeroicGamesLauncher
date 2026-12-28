import './index.css'
import { useCallback, useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LoaderCircle, ScanSearch } from 'lucide-react'

import type {
  MissingSideloadGame,
  ScannedSideloadGame
} from 'common/sideload_presets'
import { Alert, Badge, Button, Icon, Tooltip } from 'frontend/components/UI'
import Checkbox from 'frontend/components/UI/Checkbox'
import {
  Modal,
  ModalContent,
  ModalFooter,
  ModalHeader
} from 'frontend/components/UI/Modal'
import ContextProvider from 'frontend/state/ContextProvider'
import { useLocation, useNavigate } from 'react-router-dom'

type Props = {
  presetId: string
  launcherTitle: string
}

function ScanGamesButton({ presetId, launcherTitle }: Props) {
  const { t } = useTranslation('gamepage')
  const location = useLocation()
  const navigate = useNavigate()
  const autoScan = Boolean(
    (location.state as { autoScanGames?: boolean } | null)?.autoScanGames
  )
  const [open, setOpen] = useState(false)
  const [autoOpened, setAutoOpened] = useState(false)

  useEffect(() => {
    if (!autoScan) {
      return
    }
    setAutoOpened(true)
    setOpen(true)
    navigate(location.pathname, {
      replace: true,
      state: { ...location.state, autoScanGames: false }
    })
  }, [autoScan])

  return (
    <>
      <Tooltip content={t('scan-games.button', 'Scan installed games')} asChild>
        <Button
          variant="secondary"
          className="gameActions__scan"
          aria-label={t('scan-games.button', 'Scan installed games')}
          onClick={() => setOpen(true)}
          icon={<Icon glyph={ScanSearch} size="md" />}
        >
          {t('scan-games.button-short', 'Scan games')}
        </Button>
      </Tooltip>
      {open && (
        <ScanGamesDialog
          presetId={presetId}
          launcherTitle={launcherTitle}
          autoOpened={autoOpened}
          onClose={() => {
            setOpen(false)
            setAutoOpened(false)
          }}
        />
      )}
    </>
  )
}

function ScanGamesDialog({
  presetId,
  launcherTitle,
  autoOpened = false,
  onClose
}: Props & { autoOpened?: boolean; onClose: () => void }) {
  const { t } = useTranslation('gamepage')
  const { showDialogModal } = useContext(ContextProvider)
  const [games, setGames] = useState<ScannedSideloadGame[]>([])
  const [missing, setMissing] = useState<MissingSideloadGame[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [confirmingRemoval, setConfirmingRemoval] = useState(false)
  const [removeError, setRemoveError] = useState('')
  const [error, setError] = useState('')

  const scan = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await window.api.scanSideloadPresetGames(presetId)
      if (result.error) {
        setError(result.error)
        setGames([])
        setMissing([])
      } else {
        setGames(result.games)
        setMissing(result.missing ?? [])
        setSelected((current) => {
          const next = new Set<string>()
          for (const game of result.games) {
            if (!game.added && current.has(game.id)) {
              next.add(game.id)
            }
          }
          return next
        })
      }
    } catch (scanError) {
      setError(String(scanError))
      setGames([])
      setMissing([])
    } finally {
      setLoading(false)
    }
  }, [presetId])

  useEffect(() => {
    void scan()
  }, [scan])

  useEffect(() => {
    if (
      autoOpened &&
      !loading &&
      !error &&
      games.length === 0 &&
      missing.length === 0
    ) {
      onClose()
    }
  }, [autoOpened, loading, error, games.length, missing.length, onClose])

  const toggle = (game: ScannedSideloadGame) => {
    if (game.added) {
      return
    }
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(game.id)) {
        next.delete(game.id)
      } else {
        next.add(game.id)
      }
      return next
    })
  }

  const addSelected = async () => {
    if (!selected.size) {
      return
    }
    const selectedGames = games.filter((game) => selected.has(game.id))
    setAdding(true)
    try {
      const result = await window.api.addScannedSideloadGames(presetId, [
        ...selected
      ])
      if (result.error) {
        showDialogModal({
          title: t('scan-games.error.title', 'Could not add games'),
          message: t(
            'scan-games.error.add',
            'Could not add the selected games: {{error}}',
            { error: result.error }
          ),
          type: 'ERROR',
          buttons: [{ text: t('box.ok', 'OK') }]
        })
        return
      }

      onClose()

      if (!result.added.length) {
        showDialogModal({
          title: t('scan-games.success.title', 'Added to your library'),
          message: t(
            'scan-games.success.none',
            'No new games were added; they are already in your library.'
          ),
          type: 'MESSAGE',
          buttons: [{ text: t('box.ok', 'OK') }]
        })
        return
      }

      showDialogModal({
        title: t('scan-games.success.title', 'Added to your library'),
        message: (
          <div>
            <p>
              {t('scan-games.success.message', {
                count: result.added.length
              })}
            </p>
            <ul className="scanGamesDialog__addedList">
              {selectedGames.map((game) => (
                <li key={game.id}>{game.title}</li>
              ))}
            </ul>
          </div>
        ),
        type: 'MESSAGE',
        buttons: [{ text: t('box.ok', 'OK') }]
      })
    } catch (addError) {
      showDialogModal({
        title: t('scan-games.error.title', 'Could not add games'),
        message: String(addError),
        type: 'ERROR',
        buttons: [{ text: t('box.ok', 'OK') }]
      })
    } finally {
      setAdding(false)
    }
  }

  const removeMissing = async () => {
    setRemoving(true)
    setRemoveError('')
    try {
      for (const game of missing) {
        await window.api.uninstall(game.appName, 'sideload', false, false)
      }
      setConfirmingRemoval(false)
      await scan()
    } catch (error) {
      setRemoveError(
        t(
          'scan-games.missing.failed',
          'Could not remove the games from Heroic: {{error}}',
          { error: String(error) }
        )
      )
    } finally {
      setRemoving(false)
    }
  }

  const askRemoveMissing = () => {
    if (!missing.length) {
      return
    }
    setRemoveError('')
    setConfirmingRemoval(true)
  }

  const errorMessage = () => {
    switch (error) {
      case 'prefix-not-found':
        return t(
          'scan-games.error.prefix-not-found',
          'The Wine prefix used by {{launcher}} was not found.',
          { launcher: launcherTitle }
        )
      case 'registry-not-found':
        return t(
          'scan-games.error.registry-not-found',
          'Could not read the Wine registry for this prefix.'
        )
      case 'unsupported-platform':
        return t(
          'scan-games.error.unsupported-platform',
          'Scanning installed games is only available for Wine/Proton prefixes.'
        )
      default:
        return t(
          'scan-games.error.generic',
          'Could not scan the launcher prefix: {{error}}',
          { error }
        )
    }
  }

  return (
    <Modal showCloseButton onClose={onClose} className="scanGamesDialog">
      <ModalHeader>{t('scan-games.title', 'Scan installed games')}</ModalHeader>
      <ModalContent>
        <p className="scanGamesDialog__subtitle">
          {t(
            'scan-games.subtitle',
            'Games installed by {{launcher}} in this prefix:',
            { launcher: launcherTitle }
          )}
        </p>

        {loading && (
          <div className="scanGamesDialog__status">
            <Icon glyph={LoaderCircle} size="lg" className="spinner" />
            {t('scan-games.loading', 'Scanning the prefix…')}
          </div>
        )}

        {!loading && error && <Alert variant="error">{errorMessage()}</Alert>}

        {!loading && !error && missing.length > 0 && !confirmingRemoval && (
          <div className="scanGamesDialog__missing">
            <div>
              <strong>
                {t('scan-games.missing.title', 'Games no longer installed')}
              </strong>
              <p>
                {t(
                  'scan-games.missing.banner',
                  'Still in your Heroic library, but no longer installed by {{launcher}}:',
                  { launcher: launcherTitle }
                )}
              </p>
              <ul>
                {missing.map((game) => (
                  <li key={game.appName}>{game.title}</li>
                ))}
              </ul>
            </div>
            <Button
              variant="dangerSubtle"
              onClick={askRemoveMissing}
              disabled={loading}
            >
              {t('scan-games.missing.remove', 'Remove from Heroic')}
            </Button>
          </div>
        )}

        {!loading && !error && confirmingRemoval && (
          <div className="scanGamesDialog__confirm">
            <strong>
              {t('scan-games.missing.confirm-title', 'Remove from Heroic?')}
            </strong>
            <p>
              {t(
                'scan-games.missing.confirm-message',
                'These games were removed from {{launcher}} but are still in your Heroic library:',
                { launcher: launcherTitle }
              )}
            </p>
            <ul>
              {missing.map((game) => (
                <li key={game.appName}>{game.title}</li>
              ))}
            </ul>
            {removeError && <Alert variant="error">{removeError}</Alert>}
            <div className="scanGamesDialog__confirmActions">
              <Button
                variant="danger"
                onClick={() => void removeMissing()}
                disabled={removing}
              >
                {removing
                  ? t('scan-games.missing.removing', 'Removing…')
                  : t('scan-games.missing.remove', 'Remove from Heroic')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setConfirmingRemoval(false)}
                disabled={removing}
              >
                {t('box.cancel', 'Cancel')}
              </Button>
            </div>
          </div>
        )}

        {!loading &&
          !error &&
          games.length === 0 &&
          missing.length === 0 &&
          !confirmingRemoval && (
            <Alert variant="neutral">
              {t(
                'scan-games.empty',
                'No installed games were found. Install a game through {{launcher}}, then use Rescan.',
                { launcher: launcherTitle }
              )}
            </Alert>
          )}

        {!loading && !error && games.length > 0 && (
          <div className="scanGamesDialog__list">
            {games.map((game) => (
              <label
                key={game.id}
                className="scanGamesDialog__row"
                data-testid={`scan-game-${game.id}`}
              >
                <Checkbox
                  checked={selected.has(game.id)}
                  disabled={game.added}
                  onChange={() => toggle(game)}
                  slotProps={{
                    input: {
                      'aria-label': t('scan-games.select', 'Select {{title}}', {
                        title: game.title
                      })
                    }
                  }}
                />
                <span className="scanGamesDialog__game">
                  <span className="scanGamesDialog__gameTitle">
                    {game.title}
                  </span>
                  {game.installDir && (
                    <span className="scanGamesDialog__path">
                      {game.installDir}
                    </span>
                  )}
                  <span className="scanGamesDialog__badges">
                    <Badge variant="neutral">
                      {game.source === 'ubisoft'
                        ? 'Ubisoft Connect'
                        : game.source === 'ea'
                          ? 'EA app'
                          : 'Battle.net'}
                    </Badge>
                    <Badge variant={game.launchUrl ? 'info' : 'neutral'}>
                      {game.launchUrl
                        ? t(
                            'scan-games.launch-via',
                            'Launches via {{launcher}}',
                            {
                              launcher: launcherTitle
                            }
                          )
                        : t('scan-games.launch-direct', 'Direct executable')}
                    </Badge>
                    {game.added && (
                      <Badge variant="success">
                        {t('scan-games.added', 'Added')}
                      </Badge>
                    )}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
      </ModalContent>
      <ModalFooter className="scanGamesDialog__footer">
        <Button
          variant="secondary"
          onClick={() => void scan()}
          disabled={loading || adding}
          icon={<Icon glyph={ScanSearch} size="md" />}
        >
          {t('scan-games.rescan', 'Rescan')}
        </Button>
        <div className="scanGamesDialog__footerRight">
          <Button variant="ghost" onClick={onClose} disabled={adding}>
            {t('scan-games.cancel', 'Cancel')}
          </Button>
          <Button
            variant="primary"
            onClick={() => void addSelected()}
            disabled={!selected.size || adding}
          >
            {adding
              ? t('scan-games.adding', 'Adding…')
              : t('scan-games.add-selected', 'Add selected')}
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  )
}

export default ScanGamesButton
