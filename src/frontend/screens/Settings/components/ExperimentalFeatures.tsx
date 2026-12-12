import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import useSetting from 'frontend/hooks/useSetting'
import { ToggleSwitch } from 'frontend/components/UI'
import ContextProvider from 'frontend/state/ContextProvider'
import { ExperimentalFeatures as IExperimentalFeatures } from 'common/types'

const ExperimentalFeatures = () => {
  const FEATURES: (keyof IExperimentalFeatures)[] = [
    'enableHelp',
    'cometSupport'
  ]

  if (window.platform === 'darwin' || window.isFlatpak) {
    FEATURES.push('steamExperimentalSupport')
  }

  const { t } = useTranslation()
  const [experimentalFeatures, setExperimentalFeatures] = useSetting(
    'experimentalFeatures',
    {
      enableHelp: false,
      cometSupport: true
    }
  )
  const { handleExperimentalFeatures } = useContext(ContextProvider)

  const toggleFeature = (feature: keyof IExperimentalFeatures) => {
    const newFeatures = {
      ...experimentalFeatures,
      [feature]: !experimentalFeatures[feature]
    }
    setExperimentalFeatures(newFeatures) // update settings
    handleExperimentalFeatures(newFeatures) // update global state
  }

  /*
    Translations:
    t('setting.experimental_features.enableNewDesign', 'New design')
    t('setting.experimental_features.enableHelp', 'Help component')
    t('setting.experimental_features.cometSupport', 'Comet support')
    t('setting.experimental_features.steamExperimentalSupport', 'Steam integration (experimental)')
  */

  const descriptions: Partial<Record<keyof IExperimentalFeatures, string>> = {
    enableHelp: t(
      'setting.experimental_features_description.enableHelp',
      'Show an in-app help panel explaining the setting you are hovering'
    ),
    cometSupport: t(
      'setting.experimental_features_description.cometSupport',
      'Enable GOG Galaxy features such as achievements and multiplayer'
    ),
    steamExperimentalSupport: t(
      'setting.experimental_features_description.steamExperimentalSupport',
      'Enable Steam integration on macOS and Flatpak. It is still unstable and may not work correctly.'
    )
  }

  return (
    <>
      {FEATURES.map((feature) => {
        return (
          <div key={feature}>
            <ToggleSwitch
              htmlId={feature}
              value={experimentalFeatures[feature]}
              handleChange={() => toggleFeature(feature)}
              title={t(`setting.experimental_features.${feature}`, feature)}
              description={descriptions[feature]}
            />
          </div>
        )
      })}
    </>
  )
}

export default ExperimentalFeatures
