import type { TFunction } from 'i18next'
import type { DLCListItem } from 'frontend/components/UI/DLCList'
import { mergeDlcCatalog } from '../useDlcCatalog'

jest.mock('frontend/state/ContextProvider', () => ({}))

const t = ((_key: string, fallback: string) => fallback) as unknown as TFunction

const owned = (id: string, title: string): DLCListItem => ({
  id,
  title,
  checked: true,
  storeUrl: 'https://guess.invalid'
})

describe('mergeDlcCatalog', () => {
  it('matches owned DLCs by id', () => {
    const items = mergeDlcCatalog(
      [owned('1', 'Expansion')],
      [{ app_name: '1', title: 'Other name', imageUrl: 'art' }],
      t
    )
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ id: '1', imageUrl: 'art' })
  })

  it('matches Epic offers by title suffix', () => {
    const items = mergeDlcCatalog(
      [owned('AukPuzzle1', 'Puzzle Pack 1')],
      [
        {
          app_name: 'offer-1',
          title: 'Q.U.B.E. 2 - Puzzle Pack 1',
          storeUrl: 'https://store.epicgames.com/p/pack'
        },
        { app_name: 'offer-2', title: 'Q.U.B.E. 2 - Season Pass' }
      ],
      t
    )
    expect(items.map(({ id }) => id)).toEqual(['AukPuzzle1', 'offer-2'])
    expect(items[0].storeUrl).toBe('https://store.epicgames.com/p/pack')
    expect(items[1]).toMatchObject({
      disabled: true,
      notOwned: true,
      checked: false,
      note: 'Not owned'
    })
  })

  it('keeps owned rows without a catalog', () => {
    const rows = [owned('1', 'Expansion')]
    expect(mergeDlcCatalog(rows, [], t)).toEqual(rows)
  })
})
