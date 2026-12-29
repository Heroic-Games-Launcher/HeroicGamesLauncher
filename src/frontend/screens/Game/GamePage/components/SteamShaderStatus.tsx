import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SteamShaderReplay } from 'common/types/steam'
import { Button, ProgressBar } from 'frontend/components/UI'

interface Props {
  appName: string
}

/** Shader replay progress, with a skip button. */
const SteamShaderStatus = ({ appName }: Props) => {
  const { t } = useTranslation('gamepage')
  const [replay, setReplay] = useState<SteamShaderReplay>()
  const [skipping, setSkipping] = useState(false)

  useEffect(() => {
    setReplay(undefined)
    setSkipping(false)
    return window.api.handleSteamShaderReplay((_e, update) => {
      if (update.appId !== appName) return
      setReplay(update)
      if (!update.active) setSkipping(false)
    })
  }, [appName])

  if (!replay?.active) return null

  const skip = async () => {
    setSkipping(true)
    if (!(await window.api.skipSteamShaders(appName))) setSkipping(false)
  }

  const label = t('status.shaders', 'Processing Vulkan shaders')

  return (
    <div className="gameStatus">
      <ProgressBar
        size="md"
        showValue
        className="installProgress"
        value={replay.percent}
        label={label}
      />
      <p className="gameStatus__label">{label}</p>
      <Button
        variant="ghost"
        size="sm"
        disabled={skipping}
        onClick={() => void skip()}
      >
        {t('button.skip-shaders', 'Skip')}
      </Button>
    </div>
  )
}

export default SteamShaderStatus
