import { useTranslation } from 'react-i18next'
import SliderField from 'frontend/components/UI/SliderField'
import useSetting from 'frontend/hooks/useSetting'
import { DEFAULT_AURELIA_IDLE_MINUTES } from 'common/utils'

const AureliaDaemonIdleTimeout = () => {
  const { t } = useTranslation()
  const [minutes, setMinutes] = useSetting(
    'aureliaDaemonIdleTimeout',
    DEFAULT_AURELIA_IDLE_MINUTES
  )

  return (
    <SliderField
      htmlId="setting-aurelia-idle-timeout"
      value={minutes}
      step={5}
      min={0}
      max={120}
      onChange={setMinutes}
      label={t(
        'setting.aurelia-idle-timeout',
        'Stop the Steam background service after (minutes)'
      )}
      description={t(
        'setting.aurelia-idle-timeout-description',
        "Aurelia's background service keeps your Steam session ready and exits once idle this long. It never stops in the middle of a download or a move. 0 keeps it running. Applies the next time it starts."
      )}
      marks={[
        { value: 0, label: t('setting.aurelia-idle-timeout-never', 'Never') },
        { value: DEFAULT_AURELIA_IDLE_MINUTES, label: '15' },
        { value: 120, label: '120' }
      ]}
    />
  )
}

export default AureliaDaemonIdleTimeout
