import {
  carryZoomSelection,
  hasSelectedGameFile,
  isInstallableZoomFile,
  selectedZoomFileGroups,
  shouldShowZoomCollections,
  zoomFilesBytes,
  zoomSelectionDefaults
} from 'common/zoomFiles'
import { resolveZoomInstallSelection } from '../selection'
import { ZoomDownloadFile } from 'common/types/zoom'

const file = (id: string, extra = false): ZoomDownloadFile => ({
  id,
  name: extra ? `extra-${id}` : `game-${id}`,
  filename: extra ? `extra-${id}.zip` : `game-${id}.tar.xz`,
  size: '1 GB',
  total_size: 1024
})

const oneBuild = { game: [file('a')], extras: [] }
const buildWithExtras = { game: [file('a')], extras: [file('x', true)] }
const twoBuilds = { game: [file('a'), file('b')], extras: [file('x', true)] }

describe('zoom file selection', () => {
  it('skips the step only for a single game file without extras', () => {
    expect(shouldShowZoomCollections(oneBuild)).toBe(false)
    expect(shouldShowZoomCollections(buildWithExtras)).toBe(true)
    expect(shouldShowZoomCollections(twoBuilds)).toBe(true)
    // No files still shows the step so it can explain the empty product
    expect(shouldShowZoomCollections({ game: [], extras: [] })).toBe(true)
  })

  it('only offers files the platform install loop can apply', () => {
    expect(isInstallableZoomFile('setup.exe', 'windows')).toBe(true)
    expect(isInstallableZoomFile('manual.pdf', 'windows')).toBe(false)

    expect(isInstallableZoomFile('game.tar.xz', 'linux')).toBe(true)
    expect(isInstallableZoomFile('install.sh', 'linux')).toBe(true)
    expect(isInstallableZoomFile('installer.run', 'linux')).toBe(true)
    expect(isInstallableZoomFile('setup.exe', 'linux')).toBe(false)
    expect(isInstallableZoomFile('soundtrack.zip', 'linux')).toBe(false)
  })

  it('preselects every game file and leaves extras unchecked by default', () => {
    expect(zoomSelectionDefaults(twoBuilds)).toEqual(['a', 'b'])
    expect(
      zoomSelectionDefaults({ game: [], extras: twoBuilds.extras })
    ).toEqual([])
  })

  it('keeps stored ids, dropping files that disappeared', () => {
    expect(zoomSelectionDefaults(twoBuilds, ['a', 'gone'])).toEqual(['a'])
    expect(zoomSelectionDefaults(buildWithExtras, ['a', 'x'])).toEqual([
      'a',
      'x'
    ])
  })

  it('falls back to defaults when no stored game file exists', () => {
    expect(zoomSelectionDefaults(twoBuilds, ['x', 'gone'])).toEqual(['a', 'b'])
    expect(zoomSelectionDefaults(oneBuild, [])).toEqual(['a'])
  })

  it('counts only selected files and knows whether a game file is in', () => {
    expect(zoomFilesBytes([file('a'), file('x', true)])).toBe(2048)
    expect(hasSelectedGameFile(twoBuilds, ['x'])).toBe(false)
    expect(hasSelectedGameFile(twoBuilds, ['b'])).toBe(true)
    expect(selectedZoomFileGroups(twoBuilds, ['a']).extras).toEqual([])
  })

  it('keeps only ids that exist when the platform changes', () => {
    expect(carryZoomSelection(twoBuilds, ['a', 'x'])).toEqual(['a', 'x'])
    expect(carryZoomSelection(twoBuilds, ['a', 'gone'])).toEqual(['a'])
  })

  it('falls back to the new platform defaults when no game id survives', () => {
    const otherPlatform = {
      game: [file('b'), file('c')],
      extras: [file('x', true)]
    }

    expect(carryZoomSelection(otherPlatform, ['a', 'x'])).toEqual(['b', 'c'])
    expect(carryZoomSelection(otherPlatform, [])).toEqual(['b', 'c'])
  })

  it('rejects an install without a game file', () => {
    const result = resolveZoomInstallSelection(buildWithExtras, ['x'], 'pick')
    expect(result).toEqual({ error: 'pick' })
  })

  it('defaults to all game files when no selection is sent', () => {
    const result = resolveZoomInstallSelection(twoBuilds, undefined, 'pick')

    expect('selection' in result && result.selection.game).toHaveLength(2)
    expect('selection' in result && result.ids).toEqual(['a', 'b'])
  })

  it('keeps the selected game files and extras', () => {
    const result = resolveZoomInstallSelection(twoBuilds, ['b', 'x'], 'pick')

    expect('ids' in result && result.ids).toEqual(['b', 'x'])
    expect('selection' in result && result.selection.game).toEqual([file('b')])
  })
})
