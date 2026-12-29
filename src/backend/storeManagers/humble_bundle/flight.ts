import { HUMBLE_LIBRARY_URL } from './constants'

export function extractChunkUrls(html: string): string[] {
  const matches =
    html.match(/\/_next\/static\/chunks\/[A-Za-z0-9._-]+\.js/g) ?? []
  return [...new Set(matches)].map((path) =>
    new URL(path, HUMBLE_LIBRARY_URL).toString()
  )
}

export function parseFlightPayload(text: string): unknown {
  for (const line of text.split('\n')) {
    const match = line.match(/^1:(.*)$/)
    if (match) {
      try {
        return JSON.parse(match[1])
      } catch {
        return undefined
      }
    }
  }
  return undefined
}

export function decodeFlightHtml(html: string): string {
  const regex = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g
  let flight = ''
  let match: RegExpExecArray | null
  while ((match = regex.exec(html))) {
    try {
      flight += JSON.parse('"' + match[1] + '"')
    } catch {
      // ignore malformed chunk
    }
  }
  return flight
}

export function extractJsonAfter(text: string, key: string): unknown {
  const keyIndex = text.indexOf(key)
  if (keyIndex < 0) {
    return undefined
  }
  const start = text.indexOf('{', keyIndex + key.length)
  if (start < 0) {
    return undefined
  }

  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < text.length; index++) {
    const char = text[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '{') depth++
    else if (char === '}') {
      depth--
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, index + 1))
        } catch {
          return undefined
        }
      }
    }
  }
  return undefined
}

export function parseActionId(
  javascript: string,
  actionName: string
): string | undefined {
  const match = javascript.match(
    new RegExp(`createServerReference\\)\\("([0-9a-f]+)"[^)]*?"${actionName}"`)
  )
  return match?.[1]
}
