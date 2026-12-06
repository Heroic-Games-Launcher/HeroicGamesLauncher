import { useTranslation } from 'react-i18next'
import { InstallPlatform, Runner } from 'common/types'
import DLCList, { DLCListItem } from 'frontend/components/UI/DLCList'
import { StoreDlc, useDlcRows } from './useDlcRows'

export interface DlcSelection {
  selected: string[]
  onChange: (ids: string[]) => void
}

interface Props {
  title: string
  runner: Runner
  dlcs: StoreDlc[]
  selection: DlcSelection
  platform?: InstallPlatform
  language?: string
  onClose?: () => void
}

// Picks DLCs for a later install
const SelectDlcList = ({
  title,
  runner,
  dlcs,
  selection: { selected, onChange },
  platform,
  language,
  onClose
}: Props) => {
  const { t } = useTranslation()
  const { rows } = useDlcRows(runner, dlcs, { platform, language })

  const items: DLCListItem[] = rows.map((row) => ({
    ...row,
    checked: selected.includes(row.id)
  }))

  const onToggle = ({ id }: DLCListItem) =>
    onChange(
      selected.includes(id)
        ? selected.filter((dlcId) => dlcId !== id)
        : [...selected, id]
    )

  return (
    <DLCList
      title={title}
      items={items}
      idPrefix="dlcSelector"
      onToggle={onToggle}
      onToggleAll={onChange}
      onStoreOpen={onClose}
      toggleAllDescription={t(
        'install.dlc.selectAllDescription',
        'Install every DLC available for this game.'
      )}
    />
  )
}

export default SelectDlcList
