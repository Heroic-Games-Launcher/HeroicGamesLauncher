import { readFileSync } from 'fs'
import { join } from 'node:path'

const catalog = JSON.parse(
  readFileSync(
    join(process.cwd(), 'public/locales/en/translation.json'),
    'utf-8'
  )
) as Record<string, unknown>

interface CatalogNode {
  [key: string]: string | CatalogNode
}

describe('zoom catalog', () => {
  it('has the zoom keys at the top level, not under header', () => {
    expect(catalog.zoom).toBeDefined()
    expect((catalog.header as CatalogNode).zoom).toBeUndefined()
  })

  it('keeps stores and uncategorized at the top level too', () => {
    const header = catalog.header as CatalogNode

    expect(header.zoom).toBeUndefined()
    expect(header.stores).toBeUndefined()
    expect(header.uncategorized).toBeUndefined()
    expect(catalog.stores).toBe('Stores')
    expect(catalog.uncategorized).toBe('Uncategorized')
  })

  it('resolves the collection copy and its plural summary', () => {
    const zoom = catalog.zoom as CatalogNode
    const collections = zoom.collections as CatalogNode

    expect(collections.title).toBe('Select files to install')
    expect(collections.description).toBe(
      'This product includes more than one file. Pick what you want to install.'
    )
    expect(collections.noFiles).toBe('This product has no files to install.')
    expect(collections.noBuildHint).toBe(
      'Choose another platform to see its files.'
    )
    expect(collections.changePlatform).toBe('Change platform')
    expect(collections.selectedTotal).toBe('Selected: {{size}}')
    expect(collections.extrasSummary_one).toBe('{{count}} files · {{size}}')
    expect(collections.extrasSummary_other).toBe('{{count}} files · {{size}}')
  })
})
