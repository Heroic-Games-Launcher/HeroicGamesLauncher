import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { ToggleSwitch } from 'frontend/components/UI'
import useSetting from 'frontend/hooks/useSetting'
import ContextProvider from 'frontend/state/ContextProvider'

const DisableHumbleAffiliate = () => {
  const { t } = useTranslation()
  const [enableHumbleAffiliate, setEnableHumbleAffiliate] = useSetting(
    'enableHumbleAffiliate',
    false
  )
  const { setDisableHumbleAffiliate: setDisableHumbleAffiliateContext } =
    useContext(ContextProvider)

  const handleChange = () => {
    setEnableHumbleAffiliate(!enableHumbleAffiliate)
    setDisableHumbleAffiliateContext(enableHumbleAffiliate)
  }

  return (
    <ToggleSwitch
      htmlId="disableHumbleAffiliate"
      value={!enableHumbleAffiliate}
      handleChange={handleChange}
      title={t(
        'setting.disableHumbleAffiliate',
        'Disable Humble affiliate link'
      )}
      description={t(
        'setting.disableHumbleAffiliateDescription',
        'Buying Humble Bundle games through Heroic helps support the project.'
      )}
    />
  )
}

export default DisableHumbleAffiliate
