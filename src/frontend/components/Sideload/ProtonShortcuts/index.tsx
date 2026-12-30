import './index.scss'

import { CircleCheck, MonitorX } from 'lucide-react'
import type { ParsedProtonShorctut } from 'common/types/proton_shorctuts'
import { CachedImage, EmptyState, Icon } from 'frontend/components/UI'
import Button from 'frontend/components/UI/Button'
import { useTranslation } from 'react-i18next'

interface Props {
  shortcuts: ParsedProtonShorctut[]
  selectedExe: string
  onSelect: (exe: string) => void
  loaded?: boolean
  launcherMode?: boolean
  launcherTitle?: string
}

export default function ProtonShortcuts({
  shortcuts,
  selectedExe,
  onSelect,
  loaded = true,
  launcherMode = false,
  launcherTitle
}: Props) {
  const { t } = useTranslation('gamepage')

  return (
    <div className="protonShortcutsSection">
      {!!shortcuts.length && (
        <h5 className="protonShortcutsTitle">
          {launcherMode
            ? t(
                'sideload.info.launcher-shortcuts-title',
                'Detected software — choose the launcher'
              )
            : t('sideload.info.proton-shortcuts', 'Detected software')}
        </h5>
      )}
      {launcherMode && (
        <p className="protonShortcutsHint">
          {t(
            'sideload.info.launcher-shortcuts-hint',
            'Heroic found the executables below. Keep the launcher ({{title}}) selected; game executables are added later with Scan games.',
            { title: launcherTitle ?? '' }
          )}
        </p>
      )}
      <div className="proton-shortcuts">
        {loaded && !shortcuts.length && !selectedExe && (
          <EmptyState
            glyph={MonitorX}
            title={t(
              'sideload.info.no-proton-shortcuts.title',
              'No shortcuts found'
            )}
            description={t(
              'sideload.info.no-proton-shortcuts.subtitle',
              "Heroic didn't detect any installed software. Please select the executable manually instead."
            )}
          />
        )}
        {shortcuts.map((shortcut) => {
          const isSelected = selectedExe === shortcut.executable
          const isLauncherShortcut =
            !launcherMode ||
            shortcut.name.localeCompare(launcherTitle ?? '', undefined, {
              sensitivity: 'base'
            }) === 0
          const hasLauncherTile =
            !launcherMode ||
            shortcuts.some(
              (candidate) =>
                candidate.name.localeCompare(launcherTitle ?? '', undefined, {
                  sensitivity: 'base'
                }) === 0
            )
          const isGameExecutable =
            launcherMode && hasLauncherTile && !isLauncherShortcut

          return (
            <Button
              key={shortcut.name}
              variant="ghost"
              className={[
                'shortcutTile',
                isSelected ? 'shortcutTile--selected' : '',
                isGameExecutable ? 'shortcutTile--disabled' : ''
              ]
                .filter(Boolean)
                .join(' ')}
              disabled={isGameExecutable}
              onClick={() => {
                if (!isGameExecutable) {
                  onSelect(shortcut.executable)
                }
              }}
            >
              {shortcut.icon && (
                <CachedImage
                  className="shortcutImage"
                  src={`file://${shortcut.icon}`}
                />
              )}
              <span className="shortcutName">{shortcut.name}</span>
              {isGameExecutable && (
                <span className="shortcutTag">
                  {t('sideload.info.game-executable', 'Game executable')}
                </span>
              )}
              {isSelected && (
                <Icon
                  glyph={CircleCheck}
                  size="md"
                  className="shortcutSelectedIcon"
                />
              )}
            </Button>
          )
        })}
      </div>
    </div>
  )
}
