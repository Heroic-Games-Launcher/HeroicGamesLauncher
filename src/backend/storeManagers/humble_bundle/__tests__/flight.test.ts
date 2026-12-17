import {
  decodeFlightHtml,
  extractChunkUrls,
  extractJsonAfter,
  parseActionId,
  parseFlightPayload
} from '../flight'

const LIST_RESPONSE = [
  '0:{"a":"$@1","q":"","i":false,"b":"build"}',
  '1:{"results":[{"id":"ent-1","contentId":"creatorcrate","title":"CreatorCrate","type":"download_drm_free","deliveryMethods":["download"]}],"pagination":{"page":1,"totalPages":1,"totalDocs":1},"success":true}',
  ''
].join('\n')

describe('humble flight parsing', () => {
  test('parses the first payload line of a server action response', () => {
    const payload = parseFlightPayload(LIST_RESPONSE) as {
      results: Array<{ contentId: string }>
    }
    expect(payload.results[0].contentId).toBe('creatorcrate')
  })

  test('returns undefined when there is no payload line', () => {
    expect(parseFlightPayload('0:{"a":1}\n')).toBeUndefined()
  })

  test('decodes the RSC push chunks embedded in the HTML', () => {
    const html =
      '<script>self.__next_f.push([1,"{\\"userLibraryItem\\":{\\"id\\":\\"ent-1\\"}}"])</script>'
    expect(decodeFlightHtml(html)).toBe('{"userLibraryItem":{"id":"ent-1"}}')
  })

  test('extracts a nested JSON object after a key', () => {
    const flight =
      'prefix "userLibraryItem":{"id":"ent-1","entitlements":{"downloads":[{"downloads":[{"key":"creatorcrate_windows"}]}]}} suffix'
    const item = extractJsonAfter(flight, '"userLibraryItem":') as {
      entitlements: { downloads: Array<{ downloads: Array<{ key: string }> }> }
    }
    expect(item.entitlements.downloads[0].downloads[0].key).toBe(
      'creatorcrate_windows'
    )
  })

  test('handles braces and quotes inside JSON strings', () => {
    const flight =
      '"userLibraryItem":{"title":"Game {Deluxe} \\"Edition\\"","n":1}'
    expect(extractJsonAfter(flight, '"userLibraryItem":')).toEqual({
      title: 'Game {Deluxe} "Edition"',
      n: 1
    })
  })

  test('extracts unique Next.js chunk URLs from the HTML', () => {
    const html =
      '<script src="/_next/static/chunks/04sdu4-lyxis-.js"></script>' +
      '<script src="/_next/static/chunks/04sdu4-lyxis-.js"></script>' +
      '<script src="/_next/static/chunks/abc123.js"></script>'
    expect(extractChunkUrls(html)).toEqual([
      'https://www.humblebundle.com/_next/static/chunks/04sdu4-lyxis-.js',
      'https://www.humblebundle.com/_next/static/chunks/abc123.js'
    ])
  })

  test('reads the action id from a minified server reference', () => {
    const js =
      'let rE=(0,a0.createServerReference)("70f364767af6abd107c2d1235b65e1fbe110458dd3",a0.callServer,void 0,a0.findSourceMapURL,"getSignedUrlsForEntitlements");'
    expect(parseActionId(js, 'getSignedUrlsForEntitlements')).toBe(
      '70f364767af6abd107c2d1235b65e1fbe110458dd3'
    )
  })
})
