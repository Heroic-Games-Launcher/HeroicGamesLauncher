import { useTranslation } from 'react-i18next'
import { ZoomDownloadFile } from 'common/types/zoom'
import {
  hasSelectedGameFile,
  selectedZoomFileGroups,
  ZoomFileGroups,
  zoomFilesBytes
} from 'common/zoomFiles'
import { formatSize } from 'common/format'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import Button from 'frontend/components/UI/Button'

interface Props {
  files: ZoomFileGroups
  selectedIds: string[]
  onToggle: (fileId: string) => void
  canChangePlatform: boolean
  onChangePlatform: () => void
  onBack: () => void
}

function FileRow({
  file,
  checked,
  onToggle
}: {
  file: ZoomDownloadFile
  checked: boolean
  onToggle: (fileId: string) => void
}) {
  const units = useDisplayUnits((state) => state.units)
  const inputId = `zoom-file-${file.id}`

  return (
    <label
      className="ZoomCollections__row"
      htmlFor={inputId}
      title={file.filename}
    >
      <input
        checked={checked}
        className="ZoomCollections__checkbox"
        id={inputId}
        onChange={() => onToggle(file.id)}
        type="checkbox"
      />
      <span className="ZoomCollections__name">{file.name}</span>
      <span className="ZoomCollections__size">
        {formatSize(file.total_size, units)}
      </span>
    </label>
  )
}

export default function ZoomCollections({
  files,
  selectedIds,
  onToggle,
  canChangePlatform,
  onChangePlatform,
  onBack
}: Props) {
  const { t } = useTranslation()
  const units = useDisplayUnits((state) => state.units)

  if (!files.game.length && !files.extras.length) {
    return (
      <section className="ZoomCollections">
        <p className="ZoomCollections__empty">
          {t(
            'zoom.collections.noFiles',
            'This product has no files to install.'
          )}
        </p>
        <Button variant="secondary" onClick={onBack}>
          {t('zoom.collections.back', 'Back')}
        </Button>
      </section>
    )
  }

  const selected = selectedZoomFileGroups(files, selectedIds)
  const selectedBytes = zoomFilesBytes([...selected.game, ...selected.extras])
  const extrasBytes = zoomFilesBytes(files.extras)

  return (
    <section className="ZoomCollections">
      <h3 className="ZoomCollections__title">
        {t('zoom.collections.title', 'Select files to install')}
      </h3>
      <p className="ZoomCollections__description">
        {t(
          'zoom.collections.description',
          'This product includes more than one file. Pick what you want to install.'
        )}
      </p>

      <fieldset className="ZoomCollections__group">
        <legend>{t('zoom.collections.gameGroup', 'Game files')}</legend>

        {files.game.length === 0 ? (
          <div className="ZoomCollections__noBuild">
            <p className="ZoomCollections__empty">
              {t(
                'zoom.collections.noBuild',
                'No game files are available for this platform.'
              )}
            </p>
            {canChangePlatform ? (
              <>
                <p className="ZoomCollections__hint">
                  {t(
                    'zoom.collections.noBuildHint',
                    'Choose another platform to see its files.'
                  )}
                </p>
                <Button variant="secondary" onClick={onChangePlatform}>
                  {t('zoom.collections.changePlatform', 'Change platform')}
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={onBack}>
                {t('zoom.collections.back', 'Back')}
              </Button>
            )}
          </div>
        ) : (
          files.game.map((file) => (
            <FileRow
              key={file.id}
              checked={selectedIds.includes(file.id)}
              file={file}
              onToggle={onToggle}
            />
          ))
        )}
      </fieldset>

      {files.extras.length > 0 && (
        <details className="ZoomCollections__extras">
          <summary className="ZoomCollections__summaryRow">
            <span className="ZoomCollections__summaryLabel">
              {t('zoom.collections.extrasGroup', 'Extras')}
            </span>
            <span className="ZoomCollections__summary">
              {t(
                'zoom.collections.extrasSummary',
                '{{count}} files · {{size}}',
                {
                  count: files.extras.length,
                  size: formatSize(extrasBytes, units)
                }
              )}
            </span>
          </summary>

          <div className="ZoomCollections__extrasList">
            {files.extras.map((file) => (
              <FileRow
                key={file.id}
                checked={selectedIds.includes(file.id)}
                file={file}
                onToggle={onToggle}
              />
            ))}
          </div>
        </details>
      )}

      <p className="ZoomCollections__selectedTotal">
        {t('zoom.collections.selectedTotal', 'Selected: {{size}}', {
          size: formatSize(selectedBytes, units)
        })}
      </p>

      {files.game.length > 0 && !hasSelectedGameFile(files, selectedIds) && (
        <p className="ZoomCollections__hint">
          {t(
            'zoom.collections.selectOne',
            'Select at least one game file to continue.'
          )}
        </p>
      )}
    </section>
  )
}
