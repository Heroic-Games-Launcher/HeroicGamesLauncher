export function getIntlLocale(language: string | undefined) {
  const tag = language?.replace('_', '-')
  if (!tag) {
    return 'en'
  }
  try {
    return Intl.getCanonicalLocales(tag)[0] ?? 'en'
  } catch {
    return 'en'
  }
}
