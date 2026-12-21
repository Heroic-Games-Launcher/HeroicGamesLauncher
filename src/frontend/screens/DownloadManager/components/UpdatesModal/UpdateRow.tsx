import { useTranslation } from 'react-i18next'
import { CircleX, Clock, Gamepad2, Pause, RefreshCw } from 'lucide-react'
import { formatSize } from 'common/format'
import { supportsCapability } from 'common/runnerCapabilities'
import {
  Badge,
  Button,
  CachedImage,
  Icon,
  ProgressBar
} from 'frontend/components/UI'
import { getStoreName } from 'frontend/helpers'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import { useInstallProgress } from 'frontend/state/InstallProgress'
import type { UpdateRow } from '../../updates'

interface Props {
  row: UpdateRow
  sizeBytes?: number
  isCheckingSize: boolean
  isBulkRunning: boolean
  isPending: boolean
  onUpdate: (row: UpdateRow) => void
  onRequestSize: () => void
  registerButton: (key: string, element: HTMLButtonElement | null) => void
  registerRow: (key: string, element: HTMLLIElement | null) => void
}

export default function UpdateRowItem({
  row,
  sizeBytes,
  isCheckingSize,
  isBulkRunning,
  isPending,
  onUpdate,
  onRequestSize,
  registerButton,
  registerRow
}: Props) {
  const { t } = useTranslation()
  const units = useDisplayUnits((state) => state.units)
  const { game, title, state, isCurrent } = row
  const liveProgress = useInstallProgress(
    (store) => store[`${game.app_name}_${game.runner}`]
  )

  const cover = game.overrides?.art_cover || game.art_cover || game.art_square
  const storeName = getStoreName(game.runner, t('Other', 'Other'))
  const updateLabel = t(
    'download-manager.updates.modal.updateGame',
    'Update {{title}}',
    { title }
  )
  const updatingLabel = t(
    'download-manager.updates.modal.updatingGame',
    'Updating {{title}}',
    { title }
  )
  const showSizeLabel = t(
    'download-manager.updates.modal.showSizeGame',
    'Show download size for {{title}}',
    { title }
  )
  const checkingSizeLabel = t(
    'download-manager.updates.modal.checkingSizeGame',
    'Checking download size for {{title}}',
    { title }
  )
  const sizeHint = t(
    'download-manager.updates.modal.sizeHint',
    'Full package size for the latest version; the actual update may download less.'
  )
  const updateDisabled = isBulkRunning || isPending
  const canLookupSize =
    !game.isEAManaged &&
    !game.isUbisoftManaged &&
    supportsCapability(game.runner, 'update')
  const showSizeAction = sizeBytes === undefined && canLookupSize

  const updateButton = (
    <Button
      ref={(element) => registerButton(row.key, element)}
      variant="secondary"
      size="sm"
      icon={<Icon glyph={RefreshCw} size="md" />}
      aria-label={updateLabel}
      disabled={updateDisabled}
      onClick={() => onUpdate(row)}
    >
      {t('download-manager.updates.modal.update', 'Update')}
    </Button>
  )

  const hasStarted =
    Boolean(liveProgress?.downSpeed) || Boolean(liveProgress?.percent)
  const preparing = state === 'updating' && !hasStarted

  return (
    <li className="UpdateRow" ref={(element) => registerRow(row.key, element)}>
      <div className="UpdateRow__cover">
        {cover ? (
          <CachedImage src={cover} alt={title} />
        ) : (
          <Icon glyph={Gamepad2} size="lg" />
        )}
      </div>
      <div className="UpdateRow__text">
        <span className="UpdateRow__title" title={title}>
          {title}
        </span>
        <span
          className="UpdateRow__store"
          title={
            sizeBytes !== undefined || showSizeAction ? sizeHint : undefined
          }
        >
          {storeName}
          {sizeBytes !== undefined
            ? ` · ${t(
                'download-manager.updates.modal.downloadSize',
                'Download size'
              )} ${formatSize(sizeBytes, units)}`
            : showSizeAction && (
                <>
                  {' · '}
                  <button
                    type="button"
                    className="UpdateRow__sizeButton"
                    aria-label={
                      isCheckingSize ? checkingSizeLabel : showSizeLabel
                    }
                    aria-disabled={isCheckingSize ? 'true' : undefined}
                    aria-busy={isCheckingSize ? 'true' : undefined}
                    onClick={() => {
                      if (!isCheckingSize) onRequestSize()
                    }}
                  >
                    {isCheckingSize
                      ? t(
                          'download-manager.updates.modal.checkingSize',
                          'Checking…'
                        )
                      : t(
                          'download-manager.updates.modal.showSize',
                          'Show size'
                        )}
                  </button>
                </>
              )}
        </span>
      </div>
      <div className="UpdateRow__trailing">
        {state === 'available' && updateButton}

        {state === 'queued' && (
          <Badge variant="neutral" glyph={Clock}>
            {t('queue.label.queued', 'Queued')}
          </Badge>
        )}

        {state === 'updating' && (
          <div className="UpdateRow__progress">
            <span className="UpdateRow__progressLabel">
              {preparing
                ? t('status.preparing', 'Preparing…')
                : t('download-manager.updates.modal.updating', 'Updating')}
            </span>
            <ProgressBar
              size="sm"
              tone="success"
              value={preparing ? undefined : liveProgress?.percent}
              showValue={!preparing}
              label={updatingLabel}
            />
          </div>
        )}

        {state === 'paused' && (
          <>
            <Badge variant="warning" glyph={Pause}>
              {t('queue.label.paused', 'Paused')}
            </Badge>
            {isCurrent && (
              <div className="UpdateRow__progress">
                <ProgressBar
                  size="sm"
                  tone="warning"
                  value={liveProgress?.percent ?? 0}
                  showValue
                  label={updatingLabel}
                />
              </div>
            )}
          </>
        )}

        {state === 'failed' && (
          <>
            <Badge variant="error" glyph={CircleX}>
              {t('download-manager.updates.modal.failed', 'Failed')}
            </Badge>
            {updateButton}
          </>
        )}
      </div>
    </li>
  )
}
