import { getGamePageBackNavigation } from '../backNavigation'

describe('getGamePageBackNavigation', () => {
  it('returns to the Library and requests its state to be restored', () => {
    expect(getGamePageBackNavigation({ fromDM: false })).toEqual({
      to: '/',
      state: { restoreLibraryState: true }
    })
  })

  it('returns to the Download Manager without touching Library state', () => {
    expect(getGamePageBackNavigation({ fromDM: true })).toEqual({
      to: '/download-manager'
    })
  })
})
