import { runAurelia } from '../aurelia'
import {
  browseWorkshop,
  runWorkshopAction,
  voteWorkshopItem
} from '../workshop'

jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))
const mockPost = jest.fn<Promise<unknown>, unknown[]>()
jest.mock('backend/utils', () => ({
  axiosClient: { post: (...args: unknown[]) => mockPost(...args) }
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('../aurelia', () => ({ runAurelia: jest.fn() }))
jest.mock('../utils', () => ({ describeError: (e: unknown) => String(e) }))

const aurelia = runAurelia as jest.MockedFunction<typeof runAurelia>
const post = mockPost

beforeEach(() => {
  aurelia.mockReset()
  post.mockReset()
})

describe('browseWorkshop', () => {
  it('merges preview art into Aurelia results', async () => {
    aurelia.mockResolvedValueOnce({
      total: 2,
      next_cursor: 'abc',
      items: [
        { id: 11, app_id: 1, title: 'Map', file_size: 5, kind: 'Item' },
        { id: 12, app_id: 1, title: 'Pack', kind: 'Collection' }
      ]
    })
    post.mockResolvedValueOnce({
      data: {
        response: {
          publishedfiledetails: [
            {
              publishedfileid: '11',
              result: 1,
              preview_url: 'https://img/11.jpg',
              subscriptions: 42,
              tags: [{ tag: 'Maps' }]
            },
            { publishedfileid: '12', result: 9 }
          ]
        }
      }
    })

    const page = await browseWorkshop('440', {
      search: ' castle ',
      sort: 'text',
      count: 500,
      cursor: ''
    })

    expect(aurelia).toHaveBeenCalledWith([
      'workshop',
      'browse',
      '440',
      '--sort',
      'text',
      '--count',
      '100',
      '--cursor',
      '*',
      '--search',
      'castle'
    ])
    expect(page.nextCursor).toBe('abc')
    expect(page.items).toEqual([
      expect.objectContaining({
        id: '11',
        previewUrl: 'https://img/11.jpg',
        subscriptions: 42,
        tags: ['Maps'],
        isCollection: false
      }),
      expect.objectContaining({
        id: '12',
        previewUrl: undefined,
        isCollection: true
      })
    ])
  })

  it('uses Aurelia art without the public API', async () => {
    aurelia.mockResolvedValueOnce({
      total: 1,
      next_cursor: '',
      items: [
        {
          id: 21,
          app_id: 1,
          title: 'Skin',
          preview_url: 'https://img/21.jpg',
          previews: ['https://img/21b.jpg'],
          tags: ['Skins'],
          subscriptions: 7,
          lifetime_subscriptions: 120,
          creator_id: '76561198000000001',
          creator_name: 'Mapper',
          votes_up: 9,
          votes_down: 1,
          vote_score: 0.87,
          mature: true
        }
      ]
    })

    const page = await browseWorkshop('440', {
      sort: 'trend',
      count: 20,
      cursor: '*'
    })
    expect(post).not.toHaveBeenCalled()
    expect(page.items[0]).toEqual(
      expect.objectContaining({
        previewUrl: 'https://img/21.jpg',
        previews: ['https://img/21b.jpg'],
        tags: ['Skins'],
        subscriptions: 7,
        downloads: 120,
        author: 'Mapper',
        authorId: '76561198000000001',
        rating: 8.7,
        votes: 10,
        mature: true
      })
    )
  })

  it('still lists items without previews', async () => {
    aurelia.mockResolvedValueOnce({
      total: 1,
      next_cursor: '',
      items: [{ id: 3, app_id: 1, title: 'Mod' }]
    })
    post.mockRejectedValueOnce(new Error('offline'))

    const page = await browseWorkshop('440', {
      sort: 'trend',
      count: 20,
      cursor: '*'
    })
    expect(page.items.map((i) => i.title)).toEqual(['Mod'])
  })

  it('rejects a non-numeric app id', async () => {
    await expect(
      browseWorkshop('foo; rm', { sort: 'trend', count: 1, cursor: '*' })
    ).rejects.toThrow()
    expect(aurelia).not.toHaveBeenCalled()
  })
})

describe('runWorkshopAction', () => {
  it('subscribes and installs', async () => {
    aurelia.mockResolvedValue({})
    await expect(runWorkshopAction('440', '7', 'subscribe')).resolves.toEqual({
      status: 'done'
    })
    expect(aurelia.mock.calls[0][0]).toEqual([
      'workshop',
      'subscribe',
      '7',
      '--install'
    ])
  })

  it('removes content after unsubscribing', async () => {
    aurelia.mockResolvedValue({})
    await runWorkshopAction('440', '7', 'unsubscribe')
    expect(aurelia.mock.calls.map(([argv]) => argv)).toEqual([
      ['workshop', 'unsubscribe', '7'],
      ['workshop', 'uninstall', '7']
    ])
  })

  it('reports Aurelia errors', async () => {
    aurelia.mockRejectedValueOnce(new Error('not logged in'))
    await expect(runWorkshopAction('440', '7', 'install')).resolves.toEqual({
      status: 'error',
      error: 'Error: not logged in'
    })
  })
})

describe('voteWorkshopItem', () => {
  it('flags Steam refusals', async () => {
    aurelia.mockRejectedValueOnce(
      new Error('Remote returned an error code: AccessDenied')
    )
    await expect(voteWorkshopItem('7', true)).resolves.toEqual(
      expect.objectContaining({ status: 'error', denied: true })
    )
    expect(aurelia).toHaveBeenCalledWith(['workshop', 'rate', '7', 'up'])
  })
})
