/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom'
import { render } from '@testing-library/react'
import { Modal } from '..'

describe('Modal focus restoration', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('restores focus to a connected opener on unmount', () => {
    const opener = document.createElement('button')
    opener.textContent = 'Open'
    document.body.appendChild(opener)
    opener.focus()

    const { unmount } = render(
      <Modal onClose={() => true}>
        <div>Modal content</div>
      </Modal>
    )
    unmount()

    expect(document.activeElement).toBe(opener)
  })

  it('uses the fallback opener when the captured element was unmounted', () => {
    const menuItem = document.createElement('button')
    menuItem.textContent = 'Edit Game'
    document.body.appendChild(menuItem)
    menuItem.focus()

    const cardLink = document.createElement('a')
    cardLink.href = '#/game'
    cardLink.textContent = 'Game card'
    document.body.appendChild(cardLink)

    const { unmount } = render(
      <Modal onClose={() => true} restoreFocusFallback={() => cardLink}>
        <div>Modal content</div>
      </Modal>
    )
    menuItem.remove()
    unmount()

    expect(document.activeElement).toBe(cardLink)
  })

  it('uses the fallback opener when focus was on the document body', () => {
    const cardLink = document.createElement('a')
    cardLink.href = '#/game'
    cardLink.textContent = 'Game card'
    document.body.appendChild(cardLink)

    const { unmount } = render(
      <Modal onClose={() => true} restoreFocusFallback={() => cardLink}>
        <div>Modal content</div>
      </Modal>
    )
    unmount()

    expect(document.activeElement).toBe(cardLink)
  })
})
