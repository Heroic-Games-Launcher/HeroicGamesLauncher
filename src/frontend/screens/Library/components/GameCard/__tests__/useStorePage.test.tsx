/** @jest-environment jsdom */
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen
} from '@testing-library/react'
import ContextMenu from '../../ContextMenu'
import { useStorePage } from '../useStorePage'

const mockNavigate = jest.fn()
const unavailable = jest.fn()
const getExtraInfo = jest.fn()
const openWebviewPage = jest.fn()
const gog = { runner: 'gog', app_name: '123' } as const
const storeUrl = 'https://af.gog.com/game/test?as=123&lang=en'

jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate }))
jest.mock('../../ContextMenu/index.css', () => ({}))
Object.defineProperty(window, 'api', {
  value: { getExtraInfo, openWebviewPage, logError: jest.fn() }
})

beforeEach(() => {
  jest.resetAllMocks()
})

function openMenu(game: Parameters<typeof useStorePage>[0]) {
  const { result } = renderHook(() => useStorePage(game, unavailable))
  const item = { label: 'Store Page', icon: <span />, ...result.current }
  render(<ContextMenu items={[item]}>Game</ContextMenu>)
  fireEvent.contextMenu(screen.getByText('Game'))
  return screen.getByRole('menuitem', { name: 'Store Page' })
}

it('resolves Epic on click instead of opening the guessed library URL', async () => {
  const guess = 'https://store.epicgames.com/p/lonestar'
  const url = `${guess}-83f143`
  const lookup = Promise.resolve({ storeUrl: url })
  getExtraInfo.mockReturnValue(lookup)
  const button = openMenu({
    runner: 'legendary',
    app_name: 'lonestar',
    store_url: guess,
    extra: { reqs: [], storeUrl: guess }
  })
  expect(getExtraInfo).not.toHaveBeenCalled()
  fireEvent.click(button)
  expect(screen.getByRole('progressbar')).toBeTruthy()
  expect(button.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(button)
  await act(() => lookup)
  expect(getExtraInfo).toHaveBeenCalledTimes(1)
  expect(mockNavigate).toHaveBeenCalledWith(
    `/store-page?store-url=${encodeURIComponent(url)}`
  )
  expect(openWebviewPage).not.toHaveBeenCalled()
})

it.each(['ctrl', 'middle', 'dismiss'])(
  'handles %s during GOG lookup',
  async (action) => {
    const lookup = Promise.resolve({ storeUrl })
    getExtraInfo.mockReturnValue(lookup)
    const button = openMenu(gog)
    if (action === 'middle') {
      fireEvent(
        button,
        new MouseEvent('auxclick', { button: 1, bubbles: true })
      )
    } else {
      fireEvent.click(button, { ctrlKey: true })
      if (action === 'dismiss') fireEvent.keyDown(button, { key: 'Escape' })
    }
    await act(() => lookup)
    if (action === 'dismiss') expect(openWebviewPage).not.toHaveBeenCalled()
    else expect(openWebviewPage).toHaveBeenCalledWith(storeUrl)
    expect(mockNavigate).not.toHaveBeenCalled()
  }
)

it('reports a failed lookup and retries on the next click', async () => {
  getExtraInfo
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ storeUrl })
  const { result } = renderHook(() => useStorePage(gog, unavailable))
  const { signal } = new AbortController()
  await result.current.onLinkClick(signal, false)
  expect(unavailable).toHaveBeenCalledTimes(1)
  await result.current.onLinkClick(signal, false)
  expect(mockNavigate).toHaveBeenCalledWith(
    `/store-page?store-url=${encodeURIComponent(storeUrl)}`
  )
})

it.each([
  { runner: 'nile' },
  { runner: 'sideload', store_url: storeUrl }
] as const)('hides the link for $runner', (game) => {
  const { result } = renderHook(() =>
    useStorePage({ ...game, app_name: 'a' }, unavailable)
  )
  expect(result.current.show).toBe(false)
})
