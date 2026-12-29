import {
  pickLaunchCandidate,
  type ButlerdVerdictCandidate
} from '../launchCandidate'

function candidate(
  path: string,
  flavor: string | undefined,
  size = 100,
  depth = 0
): ButlerdVerdictCandidate {
  return { path, flavor, size, depth }
}

const pick = (
  candidates: ButlerdVerdictCandidate[],
  key: 'linux' | 'osx' | 'windows' = 'linux'
) => pickLaunchCandidate({ candidates }, key)

describe('pickLaunchCandidate on Linux', () => {
  it('picks the native binary over larger data files', () => {
    const picked = pick([
      candidate('game-data.pck', undefined, 5000),
      candidate('game', 'linux', 1200)
    ])

    expect(picked?.path).toBe('game')
  })

  it('picks a script over larger data and ignores html', () => {
    const picked = pick([
      candidate('index.html', 'html', 9000),
      candidate('game-data.pck', undefined, 5000),
      candidate('start.sh', 'script', 200, 0),
      candidate('tools/build.sh', 'script', 900, 2)
    ])

    expect(picked?.path).toBe('start.sh')
  })

  it('picks a script reported through scriptInfo', () => {
    const picked = pick([
      candidate('game-data.pck', undefined, 5000),
      {
        ...candidate('start', 'script', 200, 0),
        scriptInfo: { interpreter: 'sh' }
      }
    ])

    expect(picked?.path).toBe('start')
  })

  it('prefers a native binary over a script', () => {
    const picked = pick([
      candidate('start.sh', 'script', 2000),
      candidate('game', 'linux', 1000)
    ])

    expect(picked?.path).toBe('game')
  })

  it('skips the Unity debug players in favor of the game binary', () => {
    const picked = pick([
      {
        ...candidate('UnityPlayer_s.debug', 'linux', 41306552),
        linuxInfo: { symbols: true }
      },
      {
        ...candidate('LinuxPlayer_s.debug', 'linux', 16064),
        linuxInfo: { symbols: true }
      },
      candidate('ALightLongGoneInstrumental.x86_64', 'linux', 14744)
    ])

    expect(picked?.path).toBe('ALightLongGoneInstrumental.x86_64')
  })

  it('skips debug files even without the symbols flag', () => {
    const picked = pick([
      candidate('UnityPlayer_s.debug', 'linux', 41306552),
      candidate('game', 'linux', 14744)
    ])

    expect(picked?.path).toBe('game')
  })

  it('returns undefined when only debug players are reported', () => {
    expect(
      pick([
        {
          ...candidate('UnityPlayer_s.debug', 'linux', 41306552),
          linuxInfo: { symbols: true }
        }
      ])
    ).toBeUndefined()
  })

  it('returns undefined when there is no launchable flavor', () => {
    const picked = pick([
      candidate('index.html', 'html', 9000),
      candidate('game-data.pck', undefined, 5000),
      candidate('setup.exe', 'windows', 1000),
      candidate('Game.app', 'app-macos', 8000)
    ])

    expect(picked).toBeUndefined()
  })

  it('does not pick a script without .sh or scriptInfo', () => {
    expect(
      pick([
        candidate('launcher', 'script', 1000),
        candidate('game-data.pck', undefined, 5000)
      ])
    ).toBeUndefined()

    expect(
      pick([
        candidate('launcher', 'script', 1000),
        candidate('game.jar', 'jar', 500)
      ])?.path
    ).toBe('game.jar')
  })

  it('falls back to a jar or love bundle, not to larger game data', () => {
    expect(
      pick([
        candidate('game.jar', 'jar', 4000),
        candidate('game-data.pck', undefined, 5000)
      ])?.path
    ).toBe('game.jar')
    expect(
      pick([
        candidate('game-data.pck', undefined, 5000),
        candidate('game.love', 'love', 4000)
      ])?.path
    ).toBe('game.love')
  })

  it('returns undefined for a missing or empty verdict', () => {
    expect(pickLaunchCandidate(undefined, 'linux')).toBeUndefined()
    expect(pickLaunchCandidate({ candidates: [] }, 'linux')).toBeUndefined()
  })
})

describe('pickLaunchCandidate on Windows and macOS', () => {
  it('keeps the Windows native pick and skips auxiliary executables', () => {
    const picked = pick(
      [
        candidate('UnityCrashHandler64.exe', 'windows', 9000),
        candidate('Game.exe', 'windows', 1000),
        candidate('readme.txt', undefined, 5000)
      ],
      'windows'
    )

    expect(picked?.path).toBe('Game.exe')
  })

  it('keeps the macOS native pick', () => {
    const picked = pick(
      [
        candidate('Game.app', 'app-macos', 9000),
        candidate('Game', 'macos', 1000)
      ],
      'osx'
    )

    expect(picked?.path).toBe('Game')
  })
})
