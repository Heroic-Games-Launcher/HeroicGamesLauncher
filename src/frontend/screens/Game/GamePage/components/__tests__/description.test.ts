import {
  DESCRIPTION_PREVIEW_LENGTH,
  truncateDescription
} from '../truncate_description'

describe('truncateDescription', () => {
  it('keeps short descriptions untouched', () => {
    expect(truncateDescription('A short description.')).toBe(
      'A short description.'
    )
  })

  it('cuts long descriptions and marks the cut', () => {
    const text = 'word '.repeat(200).trim()
    const result = truncateDescription(text)

    expect(result.length).toBeLessThanOrEqual(DESCRIPTION_PREVIEW_LENGTH + 1)
    expect(result.endsWith('…')).toBe(true)
  })

  it('cuts at a word boundary', () => {
    const text = `${'a'.repeat(50)} ${'b'.repeat(50)} ${'c'.repeat(600)}`
    const result = truncateDescription(text, 120)

    expect(result).toBe(`${'a'.repeat(50)} ${'b'.repeat(50)}…`)
  })

  it('handles a long text without spaces', () => {
    const text = 'x'.repeat(700)
    const result = truncateDescription(text, 100)

    expect(result).toBe(`${'x'.repeat(100)}…`)
  })
})
