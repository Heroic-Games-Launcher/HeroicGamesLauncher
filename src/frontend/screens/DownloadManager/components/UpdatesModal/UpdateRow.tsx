import { useTranslation } from 'react-i18next'
import { CircleX, Clock, Gamepad2, Pause, RefreshCw } from 'lucide-react'
import {
  Badge,
  Button,
  CachedImage,
  Icon,
  ProgressBar
} from 'frontend/components/UI'
import { getStoreName } from 'frontend/helpers'
import { useInstallProgress } from 'frontend/state/InstallProgress'
import type { UpdateRow } from '../../updates'

interface Props {
  row: UpdateRow
  isBulkRunning: boolean
  isPending: boolean
  onUpdate: (row: UpdateRow) => void
  registerButton: (key: string, element: HTMLButtonElement | null) => void
}

export default function UpdateRowItem({
  row,
  isBulkRunning,
  isPending,
  onUpdate,
  registerButton
}: Props) {
  const { t } = useTranslation()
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
  const updateDisabled = isBulkRunning || isPending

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
    <li className="UpdateRow">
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
        <span className="UpdateRow__store">{storeName}</span>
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
