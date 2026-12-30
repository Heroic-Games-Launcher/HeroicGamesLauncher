import { addHelpItem, HelpItems, removeHelpItem } from '../helpItems'

const content = <p>Help content</p>

describe('help item state', () => {
  it('does not create a new state object when adding the same item again', () => {
    const item = { title: 'Login', content }
    const initial: HelpItems = {}
    const state = addHelpItem(initial, 'login', item)

    expect(state).not.toBe(initial)
    expect(addHelpItem(state, 'login', item)).toBe(state)
    expect(addHelpItem(state, 'login', { ...item })).toBe(state)
  })

  it('replaces an existing item when its title or content changes', () => {
    const state = addHelpItem({}, 'login', { title: 'Login', content })
    const newContent = <p>Updated help</p>

    const renamed = addHelpItem(state, 'login', {
      title: 'Accounts',
      content
    })
    expect(renamed).not.toBe(state)
    expect(renamed.login.title).toBe('Accounts')

    const updated = addHelpItem(renamed, 'login', {
      title: 'Accounts',
      content: newContent
    })
    expect(updated).not.toBe(renamed)
    expect(updated.login.content).toBe(newContent)
  })

  it('does not create a new state object when removing a missing item', () => {
    const state = addHelpItem({}, 'login', { title: 'Login', content })

    expect(removeHelpItem(state, 'settings')).toBe(state)
  })

  it('removes an existing item without mutating the previous state', () => {
    const state = addHelpItem({}, 'login', { title: 'Login', content })
    const next = removeHelpItem(state, 'login')

    expect(next).not.toBe(state)
    expect(next).toEqual({})
    expect(state.login).toBeDefined()
  })
})
