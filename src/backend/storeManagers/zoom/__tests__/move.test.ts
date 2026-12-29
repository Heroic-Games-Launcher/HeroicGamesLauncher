import { remapInstallPath, withInstallPath } from '../move'

const installed = [
  { appName: 'zoom-1', install_path: '/games/one' },
  { appName: 'zoom-2', install_path: '/games/two' }
]

describe('withInstallPath', () => {
  it('rewrites only the moved game', () => {
    const updated = withInstallPath(installed, 'zoom-2', '/new/two')

    expect(updated).toEqual([
      { appName: 'zoom-1', install_path: '/games/one' },
      { appName: 'zoom-2', install_path: '/new/two' }
    ])
  })

  it('does not mutate the stored list', () => {
    withInstallPath(installed, 'zoom-1', '/new/one')

    expect(installed[0].install_path).toBe('/games/one')
  })

  it('returns undefined for an unknown game', () => {
    expect(withInstallPath(installed, 'zoom-3', '/new/three')).toBeUndefined()
  })
})

describe('remapInstallPath', () => {
  it('re-points a path inside the old install folder', () => {
    expect(
      remapInstallPath('/old/game/start.sh', '/old/game', '/new/game')
    ).toBe('/new/game/start.sh')
  })

  it('leaves values outside the old folder untouched', () => {
    expect(remapInstallPath('/other/start.sh', '/old/game', '/new/game')).toBe(
      '/other/start.sh'
    )
  })

  it('handles a missing value', () => {
    expect(remapInstallPath(undefined, '/old', '/new')).toBeUndefined()
  })

  it('does not claim a sibling folder with a shared prefix', () => {
    expect(
      remapInstallPath('/games/Game2/start.sh', '/games/Game', '/new/Game')
    ).toBe('/games/Game2/start.sh')
  })

  it('remaps the folder itself', () => {
    expect(remapInstallPath('/games/Game', '/games/Game', '/new/Game')).toBe(
      '/new/Game'
    )
  })
})
