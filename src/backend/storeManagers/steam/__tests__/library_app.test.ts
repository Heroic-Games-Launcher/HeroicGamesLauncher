import { isLibraryApp } from '../utils'

jest.mock('backend/launcher', () => ({ callRunner: jest.fn() }))
jest.mock('backend/utils', () => ({
  getAureliaBin: jest.fn(() => ({ dir: '', bin: 'aurelia' }))
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('backend/constants/paths', () => ({
  appFolder: '/tmp/heroic',
  legacyUserDataPath: '/tmp/heroic'
}))
jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('backend/dialog/dialog', () => ({
  showDialogBoxModalAuto: jest.fn()
}))

describe('isLibraryApp', () => {
  it('hides soundtracks', () => {
    expect(isLibraryApp({ type: 'Soundtrack' })).toBe(false)
  })

  it('hides betas and playtests', () => {
    expect(isLibraryApp({ type: 'Beta' })).toBe(false)
  })

  it('keeps removed and delisted games', () => {
    expect(isLibraryApp({ type: 'Removed' })).toBe(true)
    expect(isLibraryApp({ type: 'Delisted' })).toBe(true)
  })

  it('keeps games and apps without a type', () => {
    expect(isLibraryApp({ type: 'Game' })).toBe(true)
    expect(isLibraryApp({ type: 'Advertising' })).toBe(true)
    // Aurelia before 0.3.3, or unknown
    expect(isLibraryApp({})).toBe(true)
    expect(isLibraryApp({ type: null })).toBe(true)
  })
})
