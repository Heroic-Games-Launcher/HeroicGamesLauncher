import { useTranslation } from 'react-i18next'
import { DlcCatalogEntry, InstallPlatform, Runner } from 'common/types'
import DLCList, { DLCListItem } from 'frontend/components/UI/DLCList'
import { StoreDlc, useDlcRows } from './useDlcRows'
import { mergeDlcCatalog } from './useDlcCatalog'

export interface DlcSelection {
  selected: string[]
  onChange: (ids: string[]) => void
}

interface Props {
  title: string
  runner: Runner
  dlcs: StoreDlc[]
  // Unowned ones link to the store
  catalog?: DlcCatalogEntry[]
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
  catalog = [],
  selection: { selected, onChange },
  platform,
  language,
  onClose
}: Props) => {
  const { t } = useTranslation()
  const { rows } = useDlcRows(runner, dlcs, { platform, language })

  const items = mergeDlcCatalog(
    rows.map((row) => ({ ...row, checked: selected.includes(row.id) })),
    catalog,
    t
  )

  const onToggle = ({ id, notOwned }: DLCListItem) => {
    if (notOwned) return
    onChange(
      selected.includes(id)
        ? selected.filter((dlcId) => dlcId !== id)
        : [...selected, id]
    )
  }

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
