import {
  mergeLinuxHostRow,
  standInSelection,
  withStandIn
} from '../stand_in_targets'
import type { AureliaLaunchTarget } from '../aurelia_types'

const row = (
  id: string,
  steam_mode: AureliaLaunchTarget['steam_mode'],
  more: Partial<AureliaLaunchTarget> = {}
): AureliaLaunchTarget => ({
  id,
  platform: id.startsWith('linux') ? 'linux' : 'windows',
  steam_mode,
  flags: [],
  available: true,
  missing: null,
  default: false,
  ...more
})

const windows = [
  row('windows-wine', 'wine', { default: true }),
  row('windows-host', 'host'),
  row('windows-standalone', 'none')
]

const summary = (targets: AureliaLaunchTarget[]) =>
  targets.map(({ id, steam_mode, default: isDefault }) => [
    id,
    steam_mode,
    isDefault
  ])

describe('withStandIn', () => {
  it('offers aureliaworks by default, without host Steam', () => {
    expect(summary(withStandIn(windows))).toEqual([
      ['windows-wine', 'wine', false],
      ['windows-standalone', 'aureliaworks', true]
    ])
  })

  it('keeps the default platform', () => {
    const native = [row('linux', 'none'), row('linux-host', 'host')]
    expect(summary(withStandIn([...native, ...windows]))).toEqual([
      ['linux', 'aureliaworks', false],
      ['windows-wine', 'wine', false],
      ['windows-standalone', 'aureliaworks', true]
    ])
  })

  it('skips a build that is missing', () => {
    const missing = { available: false, missing: 'build' as const }
    const targets = withStandIn([
      row('linux', 'none', { ...missing, default: true }),
      row('windows-standalone', 'none')
    ])
    expect(targets.find((target) => target.default)?.id).toBe(
      'windows-standalone'
    )
  })
})

describe('standInSelection', () => {
  it('maps host picks only with aureliaworks', () => {
    const active = withStandIn(windows)
    expect(standInSelection('windows-host', active)).toBe('windows-standalone')
    expect(standInSelection('windows-wine', active)).toBe('windows-wine')
    expect(standInSelection(undefined, active)).toBeUndefined()
    expect(standInSelection('windows-host', windows)).toBe('windows-host')
  })
})

describe('mergeLinuxHostRow', () => {
  it('drops the second native row, keeping the default', () => {
    const merged = mergeLinuxHostRow([
      row('linux', 'none'),
      row('linux-host', 'host', { default: true })
    ])
    expect(summary(merged)).toEqual([['linux', 'none', true]])
  })
})
