import { steamRuntimeForWrappers } from '../launch'

describe('steamRuntimeForWrappers', () => {
  it('only forwards a Steam runtime for native launches', () => {
    expect(steamRuntimeForWrappers(true, ['steam-runtime'])).toEqual([
      'steam-runtime'
    ])
    expect(steamRuntimeForWrappers(false, ['steam-runtime'])).toBeUndefined()
  })

  it('leaves the wrappers untouched without a runtime', () => {
    expect(steamRuntimeForWrappers(true, [])).toBeUndefined()
    expect(steamRuntimeForWrappers(true, undefined)).toBeUndefined()
  })

  it('returns a copy instead of the caller array', () => {
    const runtime = ['steam-runtime']
    expect(steamRuntimeForWrappers(true, runtime)).not.toBe(runtime)
  })
})
