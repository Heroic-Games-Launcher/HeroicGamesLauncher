import axios from 'axios'
import 'backend/storeManagers'
import type { LegendaryAppName } from '../commands/base'
import { gameInfoStore } from '../electronStores'
import LegendaryGame from '../games'

jest.mock('electron')
jest.mock('electron-store')
jest.mock('axios')
jest.mock('backend/logger', () => ({
  logDebug: jest.fn(),
  logInfo: jest.fn(),
  logError: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Legendary: 'Legendary' }
}))
jest.mock('backend/online_monitor', () => ({
  isOnline: () => true,
  onConnectivityChange: jest.fn(),
  runOnceWhenOnline: jest.fn()
}))

const game = new LegendaryGame('lonestar' as LegendaryAppName)
const mappings = [{ pageType: 'productHome', pageSlug: 'lonestar-83f143' }]
const catalog = { data: { data: { Catalog: { catalogNs: { mappings } } } } }
const storeUrl = 'https://store.epicgames.com/p/lonestar-83f143'

beforeEach(() => {
  gameInfoStore.delete('lonestar')
  jest.spyOn(game, 'getGameInfo').mockReturnValue({
    app_name: 'lonestar',
    runner: 'legendary',
    title: 'LONESTAR',
    namespace: 'lonestar',
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: false,
    canRunOffline: false
  })
})

it('keeps the catalog link even if Epic returns no product details', async () => {
  const sandbox = { configuration: [] }
  jest
    .mocked(axios)
    .mockResolvedValueOnce(catalog)
    .mockResolvedValueOnce({ data: { pages: [] } })
    .mockResolvedValueOnce({ data: { data: { Product: { sandbox } } } })
  expect((await game.getExtraInfo()).storeUrl).toBe(storeUrl)
})

it('retries a missing catalog mapping without guessing a URL or reloading requirements', async () => {
  const configs = { technicalRequirements: { windows: [] } }
  const sandbox = { configuration: [{ configs }] }
  jest
    .mocked(axios)
    .mockResolvedValueOnce({ data: { data: { Catalog: { catalogNs: null } } } })
    .mockResolvedValueOnce({ data: { pages: [] } })
    .mockResolvedValueOnce({ data: { data: { Product: { sandbox } } } })
    .mockResolvedValueOnce(catalog)
  expect((await game.getExtraInfo()).storeUrl).toBeFalsy()
  expect((await game.getExtraInfo()).storeUrl).toBe(storeUrl)
  expect(axios).toHaveBeenCalledTimes(4)
})
