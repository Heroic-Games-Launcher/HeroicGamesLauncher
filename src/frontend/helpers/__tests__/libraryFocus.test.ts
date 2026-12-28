/**
 * @jest-environment jsdom
 */
import {
  computeLibraryGridMove,
  focusLibraryGameByIndex,
  getFocusedLibraryGameIndex,
  moveLibraryGridFocus,
  setLibraryNavigationHandler
} from '../libraryFocus'

describe('computeLibraryGridMove', () => {
  it('moves inside a multi-column grid', () => {
    expect(computeLibraryGridMove(6, 'left', 5, 12)).toEqual({
      handled: true,
      nextIndex: 5
    })
    expect(computeLibraryGridMove(6, 'right', 5, 12)).toEqual({
      handled: true,
      nextIndex: 7
    })
    expect(computeLibraryGridMove(6, 'up', 5, 12)).toEqual({
      handled: true,
      nextIndex: 1
    })
    expect(computeLibraryGridMove(6, 'down', 5, 12)).toEqual({
      handled: true,
      nextIndex: 11
    })
  })

  it('hands off to spatial nav at left edge and top row', () => {
    expect(computeLibraryGridMove(5, 'left', 5, 12)).toEqual({
      handled: false,
      nextIndex: null
    })
    expect(computeLibraryGridMove(2, 'up', 5, 12)).toEqual({
      handled: false,
      nextIndex: null
    })
  })

  it('clamps down movement onto a sparse last row', () => {
    expect(computeLibraryGridMove(8, 'down', 5, 12)).toEqual({
      handled: true,
      nextIndex: 11
    })
    expect(computeLibraryGridMove(9, 'down', 5, 12)).toEqual({
      handled: true,
      nextIndex: 11
    })
  })

  it('stays put at right edge and bottom row', () => {
    expect(computeLibraryGridMove(4, 'right', 5, 12)).toEqual({
      handled: true,
      nextIndex: null
    })
    expect(computeLibraryGridMove(11, 'right', 5, 12)).toEqual({
      handled: true,
      nextIndex: null
    })
    expect(computeLibraryGridMove(10, 'down', 5, 12)).toEqual({
      handled: true,
      nextIndex: null
    })
  })

  it('returns unhandled for invalid inputs', () => {
    expect(computeLibraryGridMove(-1, 'down', 5, 12)).toEqual({
      handled: false,
      nextIndex: null
    })
    expect(computeLibraryGridMove(12, 'up', 5, 12)).toEqual({
      handled: false,
      nextIndex: null
    })
    expect(computeLibraryGridMove(0, 'down', 0, 12)).toEqual({
      handled: false,
      nextIndex: null
    })
  })
})

describe('libraryFocus DOM helpers', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    setLibraryNavigationHandler(null)
  })

  it('focuses and reads index for both grid and list cards', () => {
    document.body.innerHTML = `
      <div id="list">
        <div class="gameCardWrapper" data-game-index="0">
          <div class="gameCard"><a href="#0">Grid Game</a></div>
        </div>
        <div class="gameCardWrapper" data-game-index="1">
          <div class="gameListItem"><a href="#1">List Game</a></div>
        </div>
      </div>
    `
    const list = document.getElementById('list')

    expect(focusLibraryGameByIndex(list, 0)).toBe(true)
    expect(getFocusedLibraryGameIndex(list)).toBe(0)

    expect(focusLibraryGameByIndex(list, 1)).toBe(true)
    expect(getFocusedLibraryGameIndex(list)).toBe(1)

    expect(focusLibraryGameByIndex(list, 2)).toBe(false)
  })

  it('ignores focus inside modals or popovers', () => {
    document.body.innerHTML = `
      <div id="list">
        <div class="gameCardWrapper" data-game-index="0">
          <div class="MuiPopover-root"><button id="menuBtn">Menu</button></div>
        </div>
      </div>
    `
    const list = document.getElementById('list')
    const btn = document.getElementById('menuBtn') as HTMLButtonElement
    btn.focus()

    expect(getFocusedLibraryGameIndex(list)).toBeNull()
  })

  it('delegates moveLibraryGridFocus to registered handler', () => {
    expect(moveLibraryGridFocus('down')).toBe(false)

    const handler = jest.fn().mockReturnValue(true)
    setLibraryNavigationHandler(handler)

    expect(moveLibraryGridFocus('right')).toBe(true)
    expect(handler).toHaveBeenCalledWith('right')

    setLibraryNavigationHandler(null)
    expect(moveLibraryGridFocus('left')).toBe(false)
  })
})
