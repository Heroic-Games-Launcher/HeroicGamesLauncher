import { installLanguageArgs } from '../languages'

describe('installLanguageArgs', () => {
  it('passes a GOG language code', () => {
    expect(installLanguageArgs('en-US')).toEqual(['--lang', 'en-US'])
    expect(installLanguageArgs('pl-PL')).toEqual(['--lang', 'pl-PL'])
  })

  it.each([undefined, ''])('skips %p', (value) => {
    expect(installLanguageArgs(value)).toEqual([])
  })
})
