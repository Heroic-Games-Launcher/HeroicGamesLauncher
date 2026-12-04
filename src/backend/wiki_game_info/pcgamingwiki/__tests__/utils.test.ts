import { logDebug, logError, logWarning } from 'backend/logger'
import { fetchPCGamingWikiInfo, getInfoFromPCGamingWiki } from '../utils'
import { axiosClient } from 'backend/utils'

jest.mock('backend/logger')

describe('getInfoFromPCGamingWiki', () => {
  test('fetches successfully via title', async () => {
    const mockAxios = jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      data: { query: { search: [{ pageid: 1 }] } }
    })
    mockAxios.mockResolvedValueOnce({
      data: {
        parse: {
          wikitext: {
            '*':
              '{{Infobox game/row/reception|Metacritic|the-witcher-3-wild-hunt|10}}\n' +
              '{{Infobox game/row/reception|OpenCritic|463/the-witcher-3-wild-hunt|22}}\n' +
              '{{Infobox game/row/reception|IGDB|the-witcher-3-wild-hunt|40}}\n' +
              '|steam appid  = 100\n' +
              '|direct3d versions      = 11, 12\n' +
              '|hltb         = 10101\n'
          }
        }
      }
    })

    const result = await getInfoFromPCGamingWiki('The Witcher 3')
    expect(result).toStrictEqual(testPCGamingWikiInfo)
  })

  test('resolves the GOG id through the redirect API', async () => {
    const mockAxios = jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      status: 302,
      headers: {
        location: 'https://www.pcgamingwiki.com/wiki/The_Witcher_3:_Wild_Hunt'
      }
    })
    mockAxios.mockResolvedValueOnce({
      data: {
        parse: {
          wikitext: {
            '*':
              '{{Infobox game/row/reception|Metacritic|the-witcher-3-wild-hunt|10}}\n' +
              '{{Infobox game/row/reception|OpenCritic|463/the-witcher-3-wild-hunt|22}}\n' +
              '{{Infobox game/row/reception|IGDB|the-witcher-3-wild-hunt|40}}\n' +
              '|steam appid  = 100\n' +
              '|direct3d versions      = 11, 12\n' +
              '|hltb         = 10101\n'
          }
        }
      }
    })

    const result = await getInfoFromPCGamingWiki('The Witcher 3', '1234')
    expect(result).toStrictEqual(testPCGamingWikiInfo)
    expect(mockAxios).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('api/gog.php?page=1234'),
      expect.objectContaining({ maxRedirects: 0 })
    )
    expect(mockAxios).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('page=The%20Witcher%203%3A%20Wild%20Hunt'),
      expect.anything()
    )
  })

  test('falls back to the title search when the GOG redirect does not resolve', async () => {
    const mockAxios = jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      status: 200,
      headers: {}
    })
    mockAxios.mockResolvedValueOnce({
      data: { query: { search: [{ pageid: 1, title: 'Hades' }] } }
    })
    mockAxios.mockResolvedValueOnce({
      data: { parse: { wikitext: { '*': '|steam appid  = 100\n' } } }
    })

    const result = await getInfoFromPCGamingWiki('Hades', '1234')
    expect(result?.steamID).toBe('100')
    expect(mockAxios).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('pageid=1'),
      expect.anything()
    )
  })

  test('prefers exact title match over first search result', async () => {
    const mockAxios = jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      data: {
        query: {
          search: [
            { pageid: 2, title: 'Hades II' },
            { pageid: 1, title: 'Hades' }
          ]
        }
      }
    })
    mockAxios.mockResolvedValueOnce({
      data: {
        parse: {
          wikitext: {
            '*': '|steam appid  = 100\n'
          }
        }
      }
    })

    const result = await getInfoFromPCGamingWiki('Hades')
    expect(result?.steamID).toBe('100')
    expect(mockAxios).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('pageid=1'),
      expect.anything()
    )
  })

  test('does not find page id', async () => {
    jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      data: { query: { search: [{ pageid: undefined }] } }
    })

    const result = await getInfoFromPCGamingWiki('The Witcher 3')
    expect(result).toBeNull()
  })

  test('does not find wikitext', async () => {
    const mockAxios = jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      data: { query: { search: [{ pageid: 1 }] } }
    })
    mockAxios.mockResolvedValueOnce({
      data: {
        parse: {
          invalid: ''
        }
      }
    })

    const result = await getInfoFromPCGamingWiki('The Witcher 3')
    expect(result).toBeNull()
  })

  test('wikitext empty', async () => {
    const mockAxios = jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      data: { query: { search: [{ pageid: 1 }] } }
    })
    mockAxios.mockResolvedValueOnce({
      data: {
        parse: {
          wikitext: undefined
        }
      }
    })

    const result = await getInfoFromPCGamingWiki('The Witcher 3')
    expect(result).toBeNull()
  })

  test('catches axios throws', async () => {
    jest.spyOn(axiosClient, 'get').mockRejectedValueOnce(new Error('Failed'))

    const result = await getInfoFromPCGamingWiki('The Witcher 3')
    expect(result).toBeNull()
    expect(logError).toBeCalledWith(
      [
        'Was not able to get PCGamingWiki data for The Witcher 3: Failed',
        Error('Failed')
      ],
      'ExtraGameInfo'
    )
  })

  test('warns about a blocked wiki only once', async () => {
    jest.spyOn(axiosClient, 'get').mockRejectedValue({
      isAxiosError: true,
      response: { status: 403 },
      config: { url: 'https://www.pcgamingwiki.com/w/api.php' }
    })

    expect(await getInfoFromPCGamingWiki('Hades')).toBeNull()
    expect(logWarning).toHaveBeenCalledTimes(1)
    expect(logWarning).toHaveBeenCalledWith(
      'PCGamingWiki is refusing requests (HTTP 403); its wiki data and scores will be skipped',
      'ExtraGameInfo'
    )
    expect(logError).not.toHaveBeenCalled()

    expect(await getInfoFromPCGamingWiki('Hades II')).toBeNull()
    expect(logWarning).toHaveBeenCalledTimes(1)
    expect(logDebug).toHaveBeenCalledWith(
      'PCGamingWiki still refusing Hades II (HTTP 403)',
      'ExtraGameInfo'
    )
  })
})

describe('fetchPCGamingWikiInfo', () => {
  test('reports found with the parsed info', async () => {
    const mockAxios = jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      data: { query: { search: [{ pageid: 1 }] } }
    })
    mockAxios.mockResolvedValueOnce({
      data: { parse: { wikitext: { '*': '|steam appid  = 100\n' } } }
    })

    const result = await fetchPCGamingWikiInfo('The Witcher 3')
    expect(result.status).toBe('found')
    expect(result.status === 'found' && result.info.steamID).toBe('100')
  })

  test('reports notFound when the game has no page', async () => {
    jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      data: { query: { search: [] } }
    })

    const result = await fetchPCGamingWikiInfo('Unknown Game')
    expect(result).toStrictEqual({ status: 'notFound' })
  })

  test('reports failed when the request throws', async () => {
    jest
      .spyOn(axiosClient, 'get')
      .mockRejectedValueOnce(new Error('Request failed with status code 403'))

    const result = await fetchPCGamingWikiInfo('Minit')
    expect(result).toStrictEqual({ status: 'failed' })
  })
})

const testPCGamingWikiInfo = {
  steamID: '100',
  metacritic: {
    score: '10',
    urlid: 'the-witcher-3-wild-hunt'
  },
  genres: [''],
  opencritic: {
    score: '22',
    urlid: '463/the-witcher-3-wild-hunt'
  },
  releaseDate: [],
  igdb: {
    score: '40',
    urlid: 'the-witcher-3-wild-hunt'
  },
  howLongToBeatID: '10101',
  direct3DVersions: ['11', '12'],
  cover: undefined
}
