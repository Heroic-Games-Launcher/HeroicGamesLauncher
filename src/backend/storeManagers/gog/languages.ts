export function installLanguageArgs(installLanguage?: string): string[] {
  return installLanguage ? ['--lang', installLanguage] : []
}
