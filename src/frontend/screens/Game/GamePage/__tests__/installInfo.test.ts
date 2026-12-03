import { InstallInfo } from 'common/types'
import {
  getMissingInstallInfoAction,
  retryInstallInfoLookup
} from '../installInfo'

describe('getMissingInstallInfoAction', () => {
  it('keeps the Steam page usable when the lookup fails', () => {
    expect(getMissingInstallInfoAction('steam')).toBe('ignore')
  })

  it('marks gog as having no install info instead of an error', () => {
    expect(getMissingInstallInfoAction('gog')).toBe('install-info-unavailable')
  })

  it('keeps zoom on the not-installable path for now', () => {
    expect(getMissingInstallInfoAction('zoom')).toBe('not-installable')
  })

  it.each(['legendary', 'nile', 'sideload', 'itchio'] as const)(
    'keeps the generic error for %s',
    (runner) => {
      expect(getMissingInstallInfoAction(runner)).toBe('error')
    }
  )
})

describe('retryInstallInfoLookup', () => {
  const info = { manifest: null } as unknown as InstallInfo

  it('loads the info and clears the unavailable state', async () => {
    const onLoaded = jest.fn()
    const onUnavailableChange = jest.fn()

    const result = await retryInstallInfoLookup(
      () => Promise.resolve(info),
      onLoaded,
      onUnavailableChange
    )

    expect(result).toBe(info)
    expect(onLoaded).toHaveBeenCalledWith(info)
    expect(onUnavailableChange).toHaveBeenCalledWith(false)
  })

  it('keeps the state when the retry has no info yet', async () => {
    const onLoaded = jest.fn()
    const onUnavailableChange = jest.fn()

    const result = await retryInstallInfoLookup(
      () => Promise.resolve(null),
      onLoaded,
      onUnavailableChange
    )

    expect(result).toBeNull()
    expect(onLoaded).not.toHaveBeenCalled()
    expect(onUnavailableChange).not.toHaveBeenCalled()
  })
})
