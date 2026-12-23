import {
  standInSelection,
  withStandIn,
  withoutDefaultSteam
} from '../stand_in_targets'
import type { AureliaLaunchTarget } from '../aurelia_types'

const row = (
  id: string,
  steam_mode: AureliaLaunchTarget['steam_mode'],
  more: Partial<AureliaLaunchTarget> = {}
): AureliaLaunchTarget => ({
  id,
  platform: id.split('-')[0] as AureliaLaunchTarget['platform'],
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

  it('leaves native macOS games alone', () => {
    const mac = [
      row('macos', 'none', { default: true }),
      row('macos-host', 'host')
    ]
    expect(withStandIn(mac)).toBe(mac)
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

describe('withoutDefaultSteam', () => {
  it('opts native builds out of Steam', () => {
    const native = row('linux', 'none', { flags: ['--platform', 'linux'] })
    expect(withoutDefaultSteam(native).flags).toEqual([
      '--platform',
      'linux',
      '--steam-mode',
      'none'
    ])
  })

  it('leaves other choices alone', () => {
    const host = row('linux-host', 'host', { flags: ['--steam'] })
    const windowsRow = row('windows-standalone', 'none', {
      flags: ['--steam-mode', 'none']
    })
    expect(withoutDefaultSteam(host)).toBe(host)
    expect(withoutDefaultSteam(windowsRow)).toBe(windowsRow)
  })
})
