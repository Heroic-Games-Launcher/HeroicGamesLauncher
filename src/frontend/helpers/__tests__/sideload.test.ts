import {
  getPathDirectory,
  getSideloadFileFilters,
  isValidBrowserUrl,
  normalizeBrowserUrl,
  toFileUrl
} from '../sideload'

describe('sideload file helpers', () => {
  it('returns the executable filters for each platform', () => {
    expect(getSideloadFileFilters('Windows')).toEqual([
      { name: 'Executables', extensions: ['exe', 'msi'] },
      { name: 'Scripts', extensions: ['bat'] },
      { name: 'All', extensions: ['*'] }
    ])
    expect(getSideloadFileFilters('linux')).toEqual([
      { name: 'AppImages', extensions: ['AppImage'] },
      { name: 'Other Binaries', extensions: ['sh', 'py', 'bin'] },
      { name: 'All', extensions: ['*'] }
    ])
    expect(getSideloadFileFilters('Mac')).toEqual([
      { name: 'Apps', extensions: ['App'] },
      { name: 'Other Binaries', extensions: ['sh', 'py', 'bin'] },
      { name: 'All', extensions: ['*'] }
    ])
    expect(getSideloadFileFilters('osx')).toEqual(getSideloadFileFilters('Mac'))
    expect(getSideloadFileFilters('Browser')).toEqual([])
    expect(getSideloadFileFilters(undefined)).toEqual([])
  })

  it('converts local paths to encoded file URLs', () => {
    expect(toFileUrl('/home/user/cover #1.png')).toBe(
      'file:///home/user/cover%20%231.png'
    )
    expect(toFileUrl('C:\\Games\\cover?.png')).toBe(
      'file:///C:/Games/cover%3F.png'
    )
  })

  it('returns the directory of an executable path', () => {
    expect(getPathDirectory('C:\\Games\\game.exe')).toBe('C:\\Games')
    expect(getPathDirectory('/games/game')).toBe('/games')
    expect(getPathDirectory('C:\\game.exe')).toBe('C:\\')
    expect(getPathDirectory('game.exe')).toBe('')
  })
})

describe('browser URL helpers', () => {
  it('normalizes URLs by trimming and defaulting to https', () => {
    expect(normalizeBrowserUrl(' example.com ')).toBe('https://example.com')
    expect(normalizeBrowserUrl('http://localhost:8080')).toBe(
      'http://localhost:8080'
    )
    expect(normalizeBrowserUrl('')).toBe('')
  })

  it('validates http and https URLs after normalization', () => {
    expect(isValidBrowserUrl('example.com')).toBe(true)
    expect(isValidBrowserUrl('http://localhost:8080')).toBe(true)
    expect(isValidBrowserUrl('https://example.com/path')).toBe(true)
    expect(isValidBrowserUrl('')).toBe(false)
    expect(isValidBrowserUrl('not a valid url')).toBe(false)
    expect(isValidBrowserUrl('https://')).toBe(false)
  })
})
