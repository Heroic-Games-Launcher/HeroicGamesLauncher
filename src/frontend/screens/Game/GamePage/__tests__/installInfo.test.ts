import { InstallInfo } from 'common/types'
import {
  getMissingInstallInfoAction,
  isGoodieInstallInfo,
  retryInstallInfoLookup
} from '../installInfo'

describe('getMissingInstallInfoAction', () => {
  it('keeps the Steam page usable when the lookup fails', () => {
    expect(getMissingInstallInfoAction('steam')).toBe('ignore')
  })

  it.each(['gog', 'zoom'] as const)(
    'marks %s as having no install info instead of an error',
    (runner) => {
      expect(getMissingInstallInfoAction(runner)).toBe(
        'install-info-unavailable'
      )
    }
  )

  it.each(['legendary', 'nile', 'sideload', 'itchio'] as const)(
    'keeps the generic error for %s',
    (runner) => {
      expect(getMissingInstallInfoAction(runner)).toBe('error')
    }
  )
})

describe('retryInstallInfoLookup', () => {
  const info = { manifest: null } as unknown as InstallInfo

  it('loads the info through the same apply callback', async () => {
    const onLoaded = jest.fn()

    const result = await retryInstallInfoLookup(
      () => Promise.resolve(info),
      onLoaded
    )

    expect(result).toBe(info)
    expect(onLoaded).toHaveBeenCalledWith(info)
  })

  it('keeps the state when the retry has no info yet', async () => {
    const onLoaded = jest.fn()

    const result = await retryInstallInfoLookup(
      () => Promise.resolve(null),
      onLoaded
    )

    expect(result).toBeNull()
    expect(onLoaded).not.toHaveBeenCalled()
  })
})

describe('isGoodieInstallInfo', () => {
  it('detects the zero-size goodie manifest', () => {
    expect(
      isGoodieInstallInfo({
        manifest: { disk_size: 0, download_size: 0 }
      } as InstallInfo)
    ).toBe(true)
  })

  it('keeps a normal manifest installable', () => {
    expect(
      isGoodieInstallInfo({
        manifest: { disk_size: 100, download_size: 50 }
      } as InstallInfo)
    ).toBe(false)
    expect(isGoodieInstallInfo({} as InstallInfo)).toBe(false)
  })
})
