import { Runner } from 'common/types'
import {
  runnerCapabilities,
  supportsCapability
} from 'common/runnerCapabilities'

describe('runner capabilities', () => {
  it('offers no update, repair or cloud saves for zoom', () => {
    expect(runnerCapabilities.zoom).toEqual({
      update: false,
      repair: false,
      cloudSaves: false
    })
  })

  it('keeps update and repair for the stores that implement them', () => {
    for (const runner of ['legendary', 'gog', 'nile', 'steam', 'itchio']) {
      expect(supportsCapability(runner as Runner, 'update')).toBe(true)
      expect(supportsCapability(runner as Runner, 'repair')).toBe(true)
    }
  })

  it('reserves cloudSaves for real support, not syncSaves stubs', () => {
    expect(runnerCapabilities.nile.cloudSaves).toBe(false)
    expect(runnerCapabilities.itchio.cloudSaves).toBe(false)
    expect(runnerCapabilities.legendary.cloudSaves).toBe(true)
  })

  it('does not report capabilities for sideloaded games', () => {
    expect(supportsCapability('sideload', 'update')).toBe(false)
    expect(supportsCapability('sideload', 'cloudSaves')).toBe(false)
  })

  it('falls back to false for unknown runners', () => {
    expect(supportsCapability('unknown' as Runner, 'update')).toBe(false)
  })
})
