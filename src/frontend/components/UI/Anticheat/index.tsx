import { MouseEvent, useContext, useId, useState } from 'react'
import { AntiCheatInfo, Runner } from 'common/types'
import { createNewWindow } from 'frontend/helpers'
import { isFortniteOnLinux } from 'frontend/helpers/anticheat'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import './index.scss'
import Alert from '../Alert'
import Button from '../Button'
import DetailList from '../DetailList'
import FortniteLinuxNotice from './FortniteLinux'

type Props = {
  anticheatInfo: AntiCheatInfo | null
  appName?: string
  runner?: Runner
  // Lets stories and tests pick the platform without the app context.
  platform?: NodeJS.Platform | 'unknown'
  compact?: boolean
}

const awacyUrl = 'https://areweanticheatyet.com/'

const VARIANTS = {
  Supported: 'success',
  Running: 'success',
  Working: 'success',
  Broken: 'error',
  Denied: 'error'
} as const

export default function Anticheat({
  anticheatInfo,
  appName,
  runner,
  platform: platformOverride,
  compact = false
}: Props) {
  const { t } = useTranslation()
  const { platform: contextPlatform } = useContext(ContextProvider)
  const platform = platformOverride ?? contextPlatform
  const [expanded, setExpanded] = useState(!compact)
  const detailsId = useId()

  // Fortnite on Linux has its own notice, shown even when AreWeAntiCheatYet
  // has no data for it.
  if (isFortniteOnLinux(platform, { appName, runner })) {
    return <FortniteLinuxNotice />
  }

  if (!anticheatInfo) {
    return null
  }

  const variant = VARIANTS[anticheatInfo.status] ?? 'warning'
  const mayNotWork = ['Denied', 'Broken', 'Unknown'].includes(
    anticheatInfo.status
  )

  const latestUpdate =
    anticheatInfo.reference ||
    anticheatInfo.updates[anticheatInfo.updates.length - 1]?.reference

  const onLastReferenceClick = (event: MouseEvent) => {
    event.preventDefault()
    createNewWindow(latestUpdate)
  }

  const onAWACYClick = (event: MouseEvent) => {
    event.preventDefault()
    createNewWindow(awacyUrl)
  }

  const items = [
    {
      label: t('anticheat.anticheats', 'Anticheats'),
      value: anticheatInfo.anticheats.length
        ? anticheatInfo.anticheats.join(', ')
        : t('anticheat.removed', 'Anticheat removed')
    },
    {
      label: t('anticheat.status', 'Status'),
      value: (
        <>
          {anticheatInfo.status}
          {latestUpdate && (
            <>
              {' '}
              <a className="link" href="#" onClick={onLastReferenceClick}>
                ({t('anticheat.reference', 'Reference')})
              </a>
            </>
          )}
        </>
      )
    }
  ]

  if (platform === 'linux') {
    items.push({
      label: t('anticheat.source', 'Source'),
      value: (
        <a className="link" href="#" onClick={onAWACYClick}>
          AreWeAntiCheatYet
        </a>
      )
    })
  }

  const body = (
    <>
      {mayNotWork && (
        <p className="anticheatInfo__note">
          {t(
            'anticheat.multiplayer_may_not_work',
            'Multiplayer features may not work due to denied or broken anticheat support.'
          )}
        </p>
      )}
      <DetailList layout="inline" items={items} />
    </>
  )

  if (compact) {
    return (
      <Alert
        className="anticheatInfo anticheatInfo--compact"
        title={t('anticheat.title', 'This game includes anticheat software')}
        variant={variant}
      >
        {mayNotWork && !expanded && (
          <span className="anticheatInfo__summary">
            {t(
              'anticheat.multiplayer_may_not_work',
              'Multiplayer features may not work due to denied or broken anticheat support.'
            )}
          </span>
        )}
        <Button
          variant="link"
          className="anticheatInfo__detailsToggle"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? t('install.anticheat.hideDetails', 'Hide details')
            : t('install.anticheat.details', 'Details')}
        </Button>
        <div
          id={detailsId}
          className="anticheatInfo__details"
          hidden={!expanded}
        >
          {body}
        </div>
      </Alert>
    )
  }

  return (
    <Alert
      className="anticheatInfo"
      title={t('anticheat.title', 'This game includes anticheat software')}
      variant={variant}
    >
      {body}
    </Alert>
  )
}
