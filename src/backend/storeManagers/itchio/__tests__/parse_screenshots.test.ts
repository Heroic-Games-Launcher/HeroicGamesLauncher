import { extractItchioScreenshots } from '../parse_screenshots'

const IMG = 'https://img.itch.zone/aW1hZ2UvNTExMzA0LzI5MTIwOTQucG5n'

describe('extractItchioScreenshots', () => {
  it('reads the gallery anchors and derives the thumbnails', () => {
    const html = `
      <div class="formatted_description">
        <p>About the game</p>
        <div class="screenshot_list">
          <a href="${IMG}/original/uI3Z5J.png" data-image_lightbox="true" target="_blank">
            <img src="${IMG}/347x500/uI3Z5J.png" />
          </a>
          <a href="${IMG}2/original/wmjUTW.jpg" data-image_lightbox="true">
            <img src="${IMG}2/347x500/wmjUTW.jpg" />
          </a>
        </div>
        <p>More text</p>
      </div>
    `

    expect(extractItchioScreenshots(html)).toEqual([
      {
        full: `${IMG}/original/uI3Z5J.png`,
        thumbnail: `${IMG}/347x500/uI3Z5J.png`
      },
      {
        full: `${IMG}2/original/wmjUTW.jpg`,
        thumbnail: `${IMG}2/347x500/wmjUTW.jpg`
      }
    ])
  })

  it('returns an empty gallery when the game has no screenshots', () => {
    expect(
      extractItchioScreenshots('<div class="formatted_description">…</div>')
    ).toEqual([])
  })

  it('keeps only https images and drops duplicates', () => {
    const html = `<div class="screenshot_list">
      <a href="http://img.itch.zone/insecure.png"></a>
      <a href="https://img.itch.zone/same.png"></a>
      <a href="https://img.itch.zone/same.png"></a>
    </div>`

    expect(extractItchioScreenshots(html)).toEqual([
      { full: 'https://img.itch.zone/same.png' }
    ])
  })

  it('decodes html entities in the image urls', () => {
    const html =
      '<div class="screenshot_list"><a href="https://img.itch.zone/a.png?x=1&amp;y=2"></a></div>'

    expect(extractItchioScreenshots(html)).toEqual([
      { full: 'https://img.itch.zone/a.png?x=1&y=2' }
    ])
  })
})
