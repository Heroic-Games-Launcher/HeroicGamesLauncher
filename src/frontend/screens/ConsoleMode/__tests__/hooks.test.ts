import { computeConsoleGridLayout } from '../hooks'

describe('computeConsoleGridLayout', () => {
  it('matches Steam Deck 1280px viewport layout', () => {
    expect(computeConsoleGridLayout(1280, 1280)).toEqual({
      columns: 6,
      rowHeight: 222,
      gap: 17.92
    })
  })

  it('matches 1920px viewport layout with clamped max card width', () => {
    expect(computeConsoleGridLayout(1920, 1920)).toEqual({
      columns: 7,
      rowHeight: 293,
      gap: 26.88
    })
  })

  it('clamps to at least one column on narrow viewports', () => {
    expect(computeConsoleGridLayout(200, 200)).toEqual({
      columns: 1,
      rowHeight: 213,
      gap: 14
    })
  })
})
