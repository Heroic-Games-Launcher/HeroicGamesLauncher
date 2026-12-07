import { BrowserWindow } from 'electron'
import { backendEvents } from '../backend_events'
import { sendGameStatusUpdate, sendProgressUpdate } from '../utils'
import '../progress_bar'

jest.mock('../logger')

describe('progress_bar', () => {
  const window = {
    webContents: {
      send: jest.fn()
    },
    setProgressBar: jest.fn()
  }

  // stub windows
  beforeAll(() => {
    BrowserWindow['setAllWindows']([window])
  })

  // cleanup stubs
  afterAll(() => {
    BrowserWindow['setAllWindows']([])
  })

  // spy on `setProgressBar` method
  beforeEach(() => {
    window.setProgressBar = jest.fn()
  })

  describe('on gameStatusUpdate with status="queued"', () => {
    it('does nothing', () => {
      sendGameStatusUpdate({
        appName: 'Test',
        status: 'queued'
      })

      expect(window.setProgressBar).not.toBeCalled()
    })
  })

  describe('on gameStatusUpdate with status other than "done"', () => {
    it('sets progress bar to indeterminate', () => {
      sendGameStatusUpdate({
        appName: 'Test',
        status: 'installing'
      })

      expect(window.setProgressBar).toBeCalledWith(2)
    })

    it('starts listening for progress updates', () => {
      jest.spyOn(backendEvents, 'on')

      sendGameStatusUpdate({
        appName: 'Test',
        status: 'installing'
      })

      expect(backendEvents.on).toBeCalledWith(
        'progressUpdate-Test',
        expect.any(Function)
      )
    })

    it('replaces the listener instead of stacking another one', () => {
      const onSpy = jest.spyOn(backendEvents, 'on')
      const offSpy = jest.spyOn(backendEvents, 'off')

      sendGameStatusUpdate({ appName: 'Stacked', status: 'installing' })

      const offHandler = offSpy.mock.calls.find(
        ([event]) => event === 'progressUpdate-Stacked'
      )?.[1]
      const onHandler = onSpy.mock.calls.find(
        ([event]) => event === 'progressUpdate-Stacked'
      )?.[1]

      expect(offHandler).toBeDefined()
      expect(offHandler).toBe(onHandler)
      expect(offSpy.mock.invocationCallOrder.at(-1)).toBeLessThan(
        onSpy.mock.invocationCallOrder.at(-1)!
      )
    })
  })

  describe('on gameStatusUpdate with a paused context', () => {
    it('resets the progress bar and stops listening', () => {
      sendGameStatusUpdate({
        appName: 'Paused',
        status: 'installing',
        context: 'paused'
      })

      expect(window.setProgressBar).toBeCalledWith(-1)
      expect(backendEvents.listenerCount('progressUpdate-Paused')).toBe(0)
    })
  })

  describe('on progressUpdate-${appName}', () => {
    it('sets progress bar according to progress', () => {
      sendProgressUpdate({
        appName: 'Test',
        status: 'installing',
        progress: { percent: 42, bytes: undefined, eta: '' }
      })

      expect(window.setProgressBar).toBeCalledWith(0.42)
    })
  })

  describe('on gameStatusUpdate with status="done"', () => {
    it('removes the progress bar', () => {
      sendGameStatusUpdate({
        appName: 'Test',
        status: 'done'
      })

      expect(window.setProgressBar).toBeCalledWith(-1)
    })

    it('stops listening for progress updates', () => {
      jest.spyOn(backendEvents, 'off')

      sendGameStatusUpdate({
        appName: 'Test',
        status: 'done'
      })

      expect(backendEvents.off).toBeCalledWith(
        'progressUpdate-Test',
        expect.any(Function)
      )
    })
  })
})
