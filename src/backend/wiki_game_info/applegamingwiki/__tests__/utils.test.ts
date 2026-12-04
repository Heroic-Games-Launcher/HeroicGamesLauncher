import { logError, logWarning } from 'backend/logger'
import { getInfoFromAppleGamingWiki } from '../utils'
import { axiosClient } from 'backend/utils'
import { AppleGamingWikiInfo } from 'common/types'

jest.mock('backend/logger')
jest.mock('electron-store')

describe('getInfoFromAppleGamingWiki', () => {
  test('fetches successfully', async () => {
    const mockAxios = jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      data: { query: { search: [{ pageid: 1 }] } }
    })
    mockAxios.mockResolvedValueOnce({
      data: {
        parse: {
          wikitext: {
            '*':
              '|pcgamingwiki = The_Witcher_3:_Wild_Hunt\n' +
              '|codeweavers  = the-witcher-3-wild-hunt\n' +
              '|crossover            = Playable\n' +
              '|wine                 = Playable\n'
          }
        }
      }
    })

    const result = await getInfoFromAppleGamingWiki('The Witcher 3')
    expect(result).toStrictEqual(testAppleGamingWikiInfo)
  })

  test('does not find page id', async () => {
    jest.spyOn(axiosClient, 'get').mockResolvedValueOnce({
      data: { query: { search: [{ pageid: undefined }] } }
    })

    const result = await getInfoFromAppleGamingWiki('The Witcher 3')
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

    const result = await getInfoFromAppleGamingWiki('The Witcher 3')
    expect(result).toStrictEqual({
      crossoverLink: '',
      wineRating: '',
      crossoverRating: ''
    })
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

    const result = await getInfoFromAppleGamingWiki('The Witcher 3')
    expect(result).toStrictEqual({
      crossoverLink: '',
      wineRating: '',
      crossoverRating: ''
    })
  })

  test('catches axios throws', async () => {
    jest.spyOn(axiosClient, 'get').mockRejectedValueOnce(new Error('Failed'))

    const result = await getInfoFromAppleGamingWiki('The Witcher 3')
    expect(result).toBeNull()
    expect(logError).toBeCalledWith(
      [
        'Was not able to get AppleGamingWiki data for The Witcher 3: Failed',
        Error('Failed')
      ],
      'ExtraGameInfo'
    )
  })

  test('warns instead of dumping a stack when the wiki blocks us', async () => {
    jest.spyOn(axiosClient, 'get').mockRejectedValue({
      isAxiosError: true,
      response: { status: 403 },
      config: { url: 'https://www.applegamingwiki.com/w/api.php' }
    })

    expect(await getInfoFromAppleGamingWiki('Hades')).toBeNull()
    expect(logWarning).toHaveBeenCalledWith(
      'AppleGamingWiki is refusing requests (HTTP 403); its compatibility data will be skipped',
      'ExtraGameInfo'
    )
    expect(logError).not.toHaveBeenCalled()
  })
})

const testAppleGamingWikiInfo = {
  crossoverRating: 'Playable',
  wineRating: 'Playable',
  crossoverLink: 'the-witcher-3-wild-hunt'
} as AppleGamingWikiInfo
