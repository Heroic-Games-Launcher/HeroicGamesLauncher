import axios from 'axios'
import { createHash } from 'crypto'
import {
  chmodSync,
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync
} from 'graceful-fs'
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  resolve,
  sep
} from 'path'
import { Entry, open as openZip } from 'yauzl'
import { LogPrefix, logError, logInfo, logWarning } from 'backend/logger'
import { isMac, isWindows } from 'backend/constants/environment'
import { runWineCommand } from 'backend/launcher'
import { extractFiles, spawnAsync } from 'backend/utils'
import { GameSettings } from 'common/types'
import { HumbleInstallPlatform } from 'common/types/humble_bundle'
import { pickGameInstallDir } from './executable'

interface DownloadProgress {
  bytesDownloaded: number
  totalBytes: number
  percent: number
  speedBytesPerSecond: number
}

type ProgressCallback = (progress: DownloadProgress) => void

const DOWNLOAD_DIR = '.heroic-downloads'

function getDownloadDir(basePath: string): string {
  return join(basePath, DOWNLOAD_DIR)
}

export async function downloadToFile({
  url,
  basePath,
  appName,
  expectedMd5,
  abortSignal,
  onProgress
}: {
  url: string
  basePath: string
  appName: string
  expectedMd5?: string
  abortSignal?: AbortSignal
  onProgress: ProgressCallback
}): Promise<string> {
  const downloadDir = getDownloadDir(basePath)
  mkdirSync(downloadDir, { recursive: true })

  const urlName = basename(new URL(url).pathname) || `${appName}.zip`
  const fileName = urlName.includes('.') ? urlName : `${appName}.zip`
  const tempPath = join(downloadDir, fileName)
  const cleanup = () => {
    try {
      unlinkSync(tempPath)
    } catch {
      // ignore
    }
  }

  try {
    const response = await axios.get(url, {
      responseType: 'stream',
      signal: abortSignal,
      timeout: 0
    })

    const totalBytes = Number(response.headers['content-length'] ?? 0)
    const writer = createWriteStream(tempPath)
    const md5 = createHash('md5')

    let bytesDownloaded = 0
    let lastTick = Date.now()
    let lastBytes = 0

    await new Promise<void>((resolve, reject) => {
      response.data.on('data', (chunk: Buffer) => {
        bytesDownloaded += chunk.length
        md5.update(chunk)
        const now = Date.now()
        if (now - lastTick >= 500) {
          const elapsed = (now - lastTick) / 1000
          onProgress({
            bytesDownloaded,
            totalBytes,
            percent: totalBytes ? (bytesDownloaded / totalBytes) * 100 : 0,
            speedBytesPerSecond: (bytesDownloaded - lastBytes) / elapsed
          })
          lastTick = now
          lastBytes = bytesDownloaded
        }
      })
      response.data.on('error', reject)
      response.data.pipe(writer)
      writer.on('close', () => resolve())
      writer.on('error', reject)
    })

    if (expectedMd5) {
      const actual = md5.digest('hex')
      if (actual.toLowerCase() !== expectedMd5.toLowerCase()) {
        cleanup()
        throw new Error(
          `Humble download MD5 mismatch (expected ${expectedMd5}, got ${actual})`
        )
      }
    }

    return tempPath
  } catch (error) {
    cleanup()
    throw error
  }
}

export function cleanDownloadDir(basePath: string) {
  const downloadDir = getDownloadDir(basePath)
  try {
    if (existsSync(downloadDir)) {
      rmSync(downloadDir, { recursive: true, force: true })
    }
  } catch (error) {
    logWarning(
      ['Could not remove Humble download dir:', error],
      LogPrefix.HumbleBundle
    )
  }
}

interface InstallContext {
  appName: string
  archivePath: string
  installPath: string
  title?: string
  gameSettings?: GameSettings
  platform?: HumbleInstallPlatform
}

export async function runInstaller(ctx: InstallContext): Promise<void> {
  const lowerPath = ctx.archivePath.toLowerCase()
  const ext = extname(ctx.archivePath).toLowerCase()
  mkdirSync(ctx.installPath, { recursive: true })

  if (ext === '.dmg') {
    return mountAndCopyDmg(ctx)
  }

  if (ext === '.pkg' || ext === '.mpkg') {
    return runMacPkgInstaller(ctx)
  }

  if (ext === '.zip') {
    return extractZip(ctx.archivePath, ctx.installPath)
  }

  if (
    ext === '.gz' ||
    ext === '.bz2' ||
    ext === '.xz' ||
    ext === '.tar' ||
    lowerPath.endsWith('.tar.gz') ||
    lowerPath.endsWith('.tar.bz2') ||
    lowerPath.endsWith('.tar.xz')
  ) {
    const result = await extractFiles({
      path: ctx.archivePath,
      destination: ctx.installPath,
      strip: 0
    })
    if (result.status === 'error') {
      throw new Error(`tar extraction failed: ${result.error}`)
    }
    return
  }

  if (ext === '.sh') {
    return runShellInstaller(ctx)
  }

  if (ext === '.deb') {
    return extractDeb(ctx.archivePath, ctx.installPath)
  }

  if (ext === '.rpm') {
    throw new Error(
      'RPM packages are not supported. Choose another Linux download if available.'
    )
  }

  if (ext === '.appimage') {
    const destination = join(ctx.installPath, basename(ctx.archivePath))
    copyFileSync(ctx.archivePath, destination)
    chmodSync(destination, 0o755)
    return
  }

  if (ext === '.msi') {
    return runMsiInstaller(ctx)
  }

  if (ext === '.exe') {
    return runWindowsInstaller(ctx)
  }

  throw new Error(
    `Unsupported Humble download type: ${ext || '(none)'} (${ctx.archivePath})`
  )
}

function extractZip(archivePath: string, destination: string): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    openZip(archivePath, { lazyEntries: true }, (openError, zipFile) => {
      if (openError || !zipFile) {
        reject(openError ?? new Error(`Could not open zip: ${archivePath}`))
        return
      }

      const destinationRoot = resolve(destination) + sep

      const fail = (error: Error) => {
        try {
          zipFile.close()
        } catch {
          // already closed
        }
        reject(error)
      }

      zipFile.on('error', fail)
      zipFile.on('end', () => resolvePromise())
      zipFile.on('entry', (entry: Entry) => {
        const entryName = entry.fileName.replace(/\\/g, '/')
        const target = resolve(destination, entryName)

        if (!target.startsWith(destinationRoot)) {
          fail(
            new Error(`Zip entry escapes the destination: ${entry.fileName}`)
          )
          return
        }

        const mode = (entry.externalFileAttributes >>> 16) & 0xffff
        const isSymlink = (mode & 0o170000) === 0o120000

        if (entryName.endsWith('/')) {
          mkdirSync(target, { recursive: true })
          zipFile.readEntry()
          return
        }

        mkdirSync(dirname(target), { recursive: true })

        zipFile.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            fail(streamError ?? new Error(`Could not read ${entry.fileName}`))
            return
          }

          if (isSymlink) {
            const chunks: Buffer[] = []
            stream.on('data', (chunk: Buffer) => chunks.push(chunk))
            stream.on('error', fail)
            stream.on('end', () => {
              const linkTarget = Buffer.concat(chunks).toString('utf8')
              const resolvedLink = resolve(dirname(target), linkTarget)
              if (
                isAbsolute(linkTarget) ||
                !resolvedLink.startsWith(destinationRoot)
              ) {
                fail(
                  new Error(
                    `Zip symlink escapes the destination: ${entry.fileName}`
                  )
                )
                return
              }
              try {
                rmSync(target, { force: true })
                symlinkSync(linkTarget, target)
              } catch (error) {
                fail(error instanceof Error ? error : new Error(String(error)))
                return
              }
              zipFile.readEntry()
            })
            return
          }

          const writer = createWriteStream(target, {
            mode: mode & 0o777 || 0o644
          })
          stream.on('error', fail)
          writer.on('error', fail)
          writer.on('close', () => zipFile.readEntry())
          stream.pipe(writer)
        })
      })

      zipFile.readEntry()
    })
  })
}

async function runShellInstaller(ctx: InstallContext) {
  if (isWindows) {
    throw new Error('Cannot run a .sh installer on Windows')
  }
  chmodSync(ctx.archivePath, 0o755)
  await runShell(
    ctx.archivePath,
    [
      '--noprompt',
      '--i-agree-to-all-licenses',
      '--destination',
      ctx.installPath
    ],
    { cwd: ctx.installPath }
  )
}

async function extractDeb(archivePath: string, destination: string) {
  const { code, stderr } = await spawnAsync('dpkg-deb', [
    '-x',
    archivePath,
    destination
  ])
  if (code !== 0) {
    throw new Error(`dpkg-deb failed: ${stderr || code}`)
  }
}

async function mountAndCopyDmg(ctx: InstallContext) {
  if (!isMac) {
    throw new Error('Cannot mount a .dmg on non-macOS hosts')
  }
  const mountPoint = join(
    process.env.TMPDIR ?? '/tmp',
    `heroic-humble-mount-${Date.now()}-${ctx.appName}`
  )
  mkdirSync(mountPoint, { recursive: true })

  await runShell('hdiutil', [
    'attach',
    ctx.archivePath,
    '-mountpoint',
    mountPoint,
    '-nobrowse',
    '-noverify',
    '-noautoopen'
  ])

  try {
    const entries = readdirSync(mountPoint).filter(
      (name) => !name.startsWith('.') && name !== 'Applications'
    )
    if (!entries.length) {
      throw new Error(`Mounted DMG ${ctx.archivePath} contained no entries`)
    }
    const { code, stderr } = await spawnAsync('cp', [
      '-R',
      ...entries.map((entry) => join(mountPoint, entry)),
      ctx.installPath
    ])
    if (code !== 0) {
      throw new Error(`cp from DMG failed: ${stderr || code}`)
    }
  } finally {
    try {
      await runShell('hdiutil', ['detach', mountPoint, '-quiet'])
    } catch (error) {
      logWarning(
        [`Failed to detach ${mountPoint}; trying force:`, error],
        LogPrefix.HumbleBundle
      )
      await runShell('hdiutil', ['detach', mountPoint, '-force']).catch(
        () => {}
      )
    }
    try {
      rmSync(mountPoint, { recursive: true, force: true })
    } catch {
      // ignore
    }
  }
}

async function runMacPkgInstaller(ctx: InstallContext) {
  if (!isMac) {
    throw new Error('Cannot run a .pkg installer on non-macOS hosts')
  }
  const expanded = join(
    process.env.TMPDIR ?? '/tmp',
    `heroic-humble-pkg-${Date.now()}-${ctx.appName}`
  )
  await runShell('pkgutil', ['--expand-full', ctx.archivePath, expanded])
  try {
    const payloadRoot = findPkgPayloadRoot(expanded)
    if (!payloadRoot) {
      throw new Error(
        `Could not find a Payload directory inside expanded pkg ${ctx.archivePath}`
      )
    }
    const entries = readdirSync(payloadRoot)
    if (!entries.length) {
      throw new Error(`Empty Payload in ${ctx.archivePath}`)
    }
    const { code, stderr } = await spawnAsync('cp', [
      '-R',
      ...entries.map((entry) => join(payloadRoot, entry)),
      ctx.installPath
    ])
    if (code !== 0) {
      throw new Error(`cp from pkg payload failed: ${stderr || code}`)
    }
  } finally {
    try {
      rmSync(expanded, { recursive: true, force: true })
    } catch {
      // ignore
    }
  }
}

function findPkgPayloadRoot(root: string): string | undefined {
  let entries: string[]
  try {
    entries = readdirSync(root)
  } catch {
    return undefined
  }
  for (const entry of entries) {
    const full = join(root, entry)
    let stats
    try {
      stats = statSync(full)
    } catch {
      continue
    }
    if (!stats.isDirectory()) continue
    if (entry === 'Payload') return full
    const nested = findPkgPayloadRoot(full)
    if (nested) return nested
  }
  return undefined
}

async function runMsiInstaller(ctx: InstallContext) {
  if (isWindows) {
    const args = [
      '/i',
      ctx.archivePath,
      '/passive',
      '/norestart',
      `TARGETDIR=${ctx.installPath}`,
      `INSTALLDIR=${ctx.installPath}`,
      `APPDIR=${ctx.installPath}`
    ]
    try {
      await runShell('msiexec', args)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EACCES') throw error
      await runElevated('msiexec', args)
    }
    return
  }

  if (!ctx.gameSettings) {
    throw new Error('Wine settings missing for .msi install')
  }

  const result = await runWineCommand({
    gameSettings: ctx.gameSettings,
    commandParts: [
      'msiexec',
      '/i',
      toWineZPath(ctx.archivePath),
      '/passive',
      '/norestart'
    ],
    wait: true,
    protonVerb: 'run'
  })
  if (result.code && result.code !== 0) {
    throw new Error(`Wine msiexec exited with code ${result.code}`)
  }
}

async function runWindowsInstaller(ctx: InstallContext) {
  if (isWindows) {
    const args = [`/DIR=${ctx.installPath}`, '/NOICONS']
    try {
      await runShell(ctx.archivePath, args)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EACCES') throw error
      logWarning(
        [
          `Installer for ${ctx.appName} requires elevation;`,
          'requesting UAC prompt'
        ],
        LogPrefix.HumbleBundle
      )
      await runElevated(ctx.archivePath, args)
    }
    return
  }

  if (!ctx.gameSettings) {
    throw new Error('Wine settings missing for .exe install')
  }

  const driveCPath = wineDriveCPath(ctx.gameSettings)
  const beforeSnapshot = driveCPath
    ? snapshotInstallDirs(driveCPath)
    : new Set<string>()

  const result = await runWineCommand({
    gameSettings: ctx.gameSettings,
    commandParts: [
      ctx.archivePath,
      '/SILENT',
      `/DIR=${toWineZPath(ctx.installPath)}`,
      '/NOICONS'
    ],
    wait: true,
    protonVerb: 'run'
  })
  if (result.code && result.code !== 0) {
    throw new Error(`Wine installer exited with code ${result.code}`)
  }

  if (installPathHasContent(ctx.installPath)) {
    return
  }

  if (!driveCPath) {
    throw new Error(
      `Installer for ${ctx.appName} did not write to ${ctx.installPath} and Heroic ` +
        `cannot inspect this Wine prefix layout (likely a CrossOver bottle).`
    )
  }

  const candidate = pickGameInstallDir(
    beforeSnapshot,
    snapshotInstallDirs(driveCPath),
    ctx.title
  )
  if (!candidate) {
    throw new Error(
      `Installer for ${ctx.appName} ignored /DIR= and Heroic could not identify ` +
        `the game folder automatically.`
    )
  }

  logWarning(
    [
      `Installer ignored /DIR= for ${ctx.appName}; game landed at ${candidate}`,
      `— moving to ${ctx.installPath}`
    ],
    LogPrefix.HumbleBundle
  )
  await moveDirIntoPlace(candidate, ctx.installPath)
}

async function runElevated(exe: string, args: string[]) {
  const psQuote = (value: string) => `'${value.replace(/'/g, "''")}'`
  const cmdLine = args.map((arg) => `"${arg}"`).join(' ')
  const psCmd =
    `$p = Start-Process -FilePath ${psQuote(exe)} ` +
    `-ArgumentList ${psQuote(cmdLine)} -Verb RunAs -Wait -PassThru; ` +
    `exit $p.ExitCode`
  await runShell('powershell.exe', ['-NoProfile', '-Command', psCmd])
}

function toWineZPath(posixPath: string): string {
  const trimmed = posixPath.replace(/^\/+/, '')
  return 'Z:\\' + trimmed.replace(/\//g, '\\')
}

function wineDriveCPath(gameSettings: GameSettings): string | undefined {
  const type = gameSettings.wineVersion?.type
  if (type === 'crossover') return undefined
  if (!gameSettings.winePrefix) return undefined
  return type === 'proton'
    ? join(gameSettings.winePrefix, 'pfx', 'drive_c')
    : join(gameSettings.winePrefix, 'drive_c')
}

const PREFIX_INSTALL_ROOTS = ['Program Files', 'Program Files (x86)', 'Games']

function snapshotInstallDirs(driveCPath: string): Set<string> {
  const result = new Set<string>()
  for (const root of PREFIX_INSTALL_ROOTS) {
    const full = join(driveCPath, root)
    if (!existsSync(full)) continue
    let entries: string[]
    try {
      entries = readdirSync(full)
    } catch {
      continue
    }
    for (const entry of entries) {
      const sub = join(full, entry)
      try {
        if (statSync(sub).isDirectory()) result.add(sub)
      } catch {
        // ignore stale symlinks
      }
    }
  }
  return result
}

function installPathHasContent(installPath: string): boolean {
  try {
    return readdirSync(installPath).length > 0
  } catch {
    return false
  }
}

async function moveDirIntoPlace(src: string, dest: string) {
  try {
    rmSync(dest, { recursive: true, force: true })
    renameSync(src, dest)
    return
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error
  }
  mkdirSync(dest, { recursive: true })
  const { code, stderr } = await spawnAsync('cp', ['-a', `${src}/.`, dest])
  if (code !== 0) {
    throw new Error(`cp -a ${src}/. ${dest} failed: ${stderr || code}`)
  }
  rmSync(src, { recursive: true, force: true })
}

async function runShell(
  cmd: string,
  args: string[],
  options: { cwd?: string } = {}
): Promise<void> {
  logInfo(['Running:', cmd, args.join(' ')], LogPrefix.HumbleBundle)
  const { code, stderr } = await spawnAsync(cmd, args, {
    cwd: options.cwd,
    stdio: 'pipe'
  })
  if (code !== 0) {
    logError([cmd, 'exited with code', `${code}`], LogPrefix.HumbleBundle)
    const error = new Error(
      `${cmd} exited with code ${code}${stderr ? `: ${stderr}` : ''}`
    ) as NodeJS.ErrnoException
    if (stderr.includes('EACCES') || stderr.includes('Access is denied')) {
      error.code = 'EACCES'
    }
    throw error
  }
}
