// The name cannot be `description.ts`: `Description.tsx` lives next to it and
// Windows resolves imports case-insensitively, so rollup would pick this file
// when the components barrel imports `./Description`.
export const DESCRIPTION_PREVIEW_LENGTH = 600

/**
 * Shortens a description to the preview length, cutting at a word boundary so
 * the text does not end mid word.
 */
export function truncateDescription(
  text: string,
  limit = DESCRIPTION_PREVIEW_LENGTH
): string {
  if (text.length <= limit) {
    return text
  }

  const cut = text.slice(0, limit)
  const lastSpace = cut.lastIndexOf(' ')
  const boundary = lastSpace > limit * 0.6 ? lastSpace : cut.length

  return `${cut.slice(0, boundary).trimEnd()}…`
}
