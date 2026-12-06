import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import DLCList, { DLCListItem } from 'frontend/components/UI/DLCList'
import { SteamDLCInfo } from 'common/types/steam'

interface Props {
  title: string
  dlcs: SteamDLCInfo[]
  onChange: () => Promise<void>
}

const SteamDlcList = ({ title, dlcs, onChange }: Props) => {
  const { t } = useTranslation('gamepage')
  const [busy, setBusy] = useState<Set<string>>(new Set())

  const items: DLCListItem[] = dlcs.map((dlc) => ({
    id: dlc.appId,
    title: dlc.title,
    checked: dlc.owned && !dlc.disabled,
    disabled: !dlc.owned || busy.has(dlc.appId),
    note: dlc.owned ? undefined : t('info.dlc.notBought', 'Not owned'),
    notOwned: !dlc.owned,
    imageUrl: dlc.imageUrl,
    imageFallbackUrl: dlc.imageFallbackUrl,
    storeUrl: dlc.storeUrl,
    storeLabel: t('button.steamStore', 'Open Steam Page')
  }))

  const onToggle = async ({ id }: DLCListItem) => {
    const dlc = dlcs.find(({ appId }) => appId === id)
    if (!dlc?.owned || busy.has(id)) {
      return
    }
    setBusy((prev) => new Set(prev).add(id))
    try {
      await window.api.setSteamDlcEnabled(id, dlc.disabled)
      await onChange()
    } catch (error) {
      window.api.logError(`Failed to toggle Steam DLC: ${String(error)}`)
    } finally {
      setBusy((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  return (
    <DLCList
      title={title}
      items={items}
      idPrefix="steamDlc"
      onToggle={(item) => void onToggle(item)}
    />
  )
}

export default SteamDlcList
