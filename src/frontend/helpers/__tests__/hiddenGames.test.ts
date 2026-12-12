import type { GameInfo } from 'common/types'
import { isGameHidden } from '../hiddenGames'

const game = (extra: Partial<GameInfo> = {}) =>
  ({ app_name: '570', title: 'Dota 2', ...extra }) as GameInfo
const entry = { appName: '570', title: 'Dota 2' }
const none = { list: [], shown: [] }

describe('isGameHidden', () => {
  it('shows a plain game', () => {
    expect(isGameHidden(game(), none)).toBe(false)
  })

  it('hides a game the user hid', () => {
    expect(isGameHidden(game(), { list: [entry], shown: [] })).toBe(true)
  })

  it.each([{ licenseOnly: true }, { storeStatus: 'removed' as const }])(
    'hides %o by default',
    (extra) => {
      expect(isGameHidden(game(extra), none)).toBe(true)
    }
  )

  it('keeps delisted games visible', () => {
    expect(isGameHidden(game({ storeStatus: 'delisted' }), none)).toBe(false)
  })

  it('shows a default-hidden game once unhidden', () => {
    const removed = game({ storeStatus: 'removed' })
    expect(isGameHidden(removed, { list: [], shown: [entry] })).toBe(false)
  })

  it('hides again when the user hides it', () => {
    const removed = game({ licenseOnly: true })
    expect(isGameHidden(removed, { list: [entry], shown: [entry] })).toBe(true)
  })
})
