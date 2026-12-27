import { getIntlLocale } from 'frontend/helpers/intlLocale'

export function formatReleaseDate(date: string, locale: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return date

  const [, year, month, day] = match
  const safeLocale = getIntlLocale(locale)

  return new Date(
    Number(year),
    Number(month) - 1,
    Number(day)
  ).toLocaleDateString(safeLocale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
}
