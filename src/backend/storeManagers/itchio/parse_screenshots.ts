import { GameScreenshot } from 'common/types'
import { buildScreenshots } from '../storeManagerCommon/screenshots'

const THUMBNAIL_FORMAT = '347x500'
const ORIGINAL_FORMAT = 'original'

/**
 * Extracts the gallery of an itch.io game page.
 *
 * The page renders the gallery as a `screenshot_list` block whose anchors point
 * at the full size image:
 *
 * ```html
 * <div class="screenshot_list">
 *   <a href="https://img.itch.zone/.../original/abc.png">
 *     <img src="https://img.itch.zone/.../347x500/abc.png">
 *   </a>
 * </div>
 * ```
 */
export function extractItchioScreenshots(html: string): GameScreenshot[] {
  const block = /<div class="screenshot_list"[^>]*>([\s\S]*?)<\/div>/.exec(
    html
  )?.[1]

  if (!block) {
    return []
  }

  const candidates = [...block.matchAll(/<a[^>]*\shref="([^"]+)"/g)].map(
    (match) => {
      const full = decodeHtmlEntities(match[1])
      return { full, thumbnail: toThumbnail(full) }
    }
  )

  return buildScreenshots(candidates)
}

function toThumbnail(full: string): string | undefined {
  if (!full.includes(`/${ORIGINAL_FORMAT}/`)) {
    return undefined
  }

  return full.replace(`/${ORIGINAL_FORMAT}/`, `/${THUMBNAIL_FORMAT}/`)
}

function decodeHtmlEntities(value: string): string {
  return value.replaceAll('&amp;', '&').replaceAll('&#39;', "'")
}
