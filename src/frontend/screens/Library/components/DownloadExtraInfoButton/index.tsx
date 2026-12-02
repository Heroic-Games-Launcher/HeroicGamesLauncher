import { Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Icon from 'frontend/components/UI/Icon'
import { useExtraInfoBatchProgress } from 'frontend/state/ExtraInfoBatchProgress'

interface DownloadExtraInfoButtonProps {
  onClick: () => void
  'data-tour'?: string
}

function DownloadExtraInfoButton({
  onClick,
  'data-tour': dataTour
}: DownloadExtraInfoButtonProps) {
  const { t } = useTranslation()
  const isActive = useExtraInfoBatchProgress(({ isActive }) => isActive)

  return (
    <button
      className="downloadExtraInfoButton"
      onClick={onClick}
      data-tour={dataTour}
      disabled={isActive}
      title={t('library.downloadAllExtraInfo', 'Download All Extra Info')}
    >
      <Icon glyph={Download} size="sm" />
      {t('library.downloadAllExtraInfo', 'Download All Extra Info')}
    </button>
  )
}

export default DownloadExtraInfoButton
