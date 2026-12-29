import { formatReleaseDate } from '../formatReleaseDate'

describe('formatReleaseDate', () => {
  it('formats with the canonical locale for an underscored tag', () => {
    const expected = new Date(2024, 2, 5).toLocaleDateString('pt-BR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })

    expect(() => formatReleaseDate('2024-03-05', 'pt_BR')).not.toThrow()
    expect(formatReleaseDate('2024-03-05', 'pt_BR')).toBe(expected)
  })

  it('falls back to English for an invalid language tag', () => {
    const expected = new Date(2024, 2, 5).toLocaleDateString('en', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })

    expect(formatReleaseDate('2024-03-05', 'not_a_tag')).toBe(expected)
  })

  it('returns non-ISO input unchanged', () => {
    expect(formatReleaseDate('March 2024', 'pt_BR')).toBe('March 2024')
    expect(formatReleaseDate('', 'pt_BR')).toBe('')
  })
})
