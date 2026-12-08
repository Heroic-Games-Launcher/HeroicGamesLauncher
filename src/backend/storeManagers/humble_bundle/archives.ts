import {
  closeSync,
  createReadStream,
  createWriteStream,
  mkdirSync,
  openSync,
  readSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync
} from 'graceful-fs'
import { dirname, isAbsolute, resolve, sep } from 'path'
import { Entry, open as openZip } from 'yauzl'
import { LogPrefix, logInfo } from 'backend/logger'

const ELF_MAGIC = Buffer.from([0x7f, 0x45, 0x4c, 0x46])
const GZIP_MAGIC = Buffer.from([0x1f, 0x8b])
const BZIP2_MAGIC = Buffer.from('BZh')
const XZ_MAGIC = Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])
const ZIP_LOCAL_FILE_SIGNATURE = 0x04034b50
const ZIP_END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50
const ZIP64_END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06064b50
const ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIGNATURE = 0x07064b50

const ZIP_END_OF_CENTRAL_DIRECTORY_SIZE = 22
const ZIP_MAX_COMMENT_SIZE = 0xffff
const ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE = 56
const ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE = 20
const EMBEDDED_ZIP_TRAILER_SIZE = 64 * 1024
const MOJOSETUP_PAYLOAD_PREFIX = 'data/'
const MOJOSETUP_ENTRY_NAMES = [
  'scripts/mojosetup_mainline.lua',
  'scripts/mojosetup_mainline.luac'
]

export type ArchiveKind =
  | 'zip'
  | 'tar'
  | 'gzip'
  | 'bzip2'
  | 'xz'
  | 'elf'
  | 'script'
  | 'pe'

interface EmbeddedZip {
  offset: number
  centralDirectoryTail: Buffer
}

export interface ExtractZipOptions {
  /**
   * Only extract entries below this prefix and strip it from their paths.
   * Used for MojoSetup bundles, whose game files live under `data/`.
   */
  stripPrefix?: string
}

function readFileSlice(
  filePath: string,
  position: number,
  length: number
): Buffer {
  const descriptor = openSync(filePath, 'r')
  try {
    const buffer = Buffer.alloc(length)
    const bytesRead = readSync(descriptor, buffer, 0, length, position)
    return buffer.subarray(0, bytesRead)
  } finally {
    closeSync(descriptor)
  }
}

function lastSignatureIndex(buffer: Buffer, signature: number): number {
  for (let index = buffer.length - 4; index >= 0; index--) {
    if (buffer.readUInt32LE(index) === signature) {
      return index
    }
  }
  return -1
}

export function detectArchiveKind(filePath: string): ArchiveKind | undefined {
  const header = readFileSlice(filePath, 0, 512)

  if (header.length >= 4) {
    const signature = header.readUInt32LE(0)
    if (
      signature === ZIP_LOCAL_FILE_SIGNATURE ||
      signature === ZIP_END_OF_CENTRAL_DIRECTORY_SIGNATURE
    ) {
      return 'zip'
    }
  }
  if (header.subarray(0, ELF_MAGIC.length).equals(ELF_MAGIC)) {
    return 'elf'
  }
  if (header.subarray(0, GZIP_MAGIC.length).equals(GZIP_MAGIC)) {
    return 'gzip'
  }
  if (header.subarray(0, BZIP2_MAGIC.length).equals(BZIP2_MAGIC)) {
    return 'bzip2'
  }
  if (header.subarray(0, XZ_MAGIC.length).equals(XZ_MAGIC)) {
    return 'xz'
  }
  if (
    header.length >= 262 &&
    header.subarray(257, 262).toString() === 'ustar'
  ) {
    return 'tar'
  }
  if (header.length >= 2 && header[0] === 0x23 && header[1] === 0x21) {
    return 'script'
  }
  if (header.length >= 2 && header[0] === 0x4d && header[1] === 0x5a) {
    return 'pe'
  }
  return undefined
}

/**
 * Humble's old Linux downloads (MojoSetup) are ELF installers with a ZIP
 * payload appended. The ZIP offsets are relative to the start of the ZIP, so
 * yauzl cannot open the file directly; find where the embedded archive starts.
 */
function locateEmbeddedZip(archivePath: string): EmbeddedZip | undefined {
  const { size } = statSync(archivePath)
  const tailLength = Math.min(
    size,
    ZIP_END_OF_CENTRAL_DIRECTORY_SIZE +
      ZIP_MAX_COMMENT_SIZE +
      ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE +
      ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE
  )
  if (tailLength < ZIP_END_OF_CENTRAL_DIRECTORY_SIZE) {
    return undefined
  }

  const tail = readFileSlice(archivePath, size - tailLength, tailLength)
  const eocdIndex = lastSignatureIndex(
    tail,
    ZIP_END_OF_CENTRAL_DIRECTORY_SIGNATURE
  )
  if (eocdIndex < 0) {
    return undefined
  }

  const eocdPosition = size - tailLength + eocdIndex
  let centralDirectorySize = tail.readUInt32LE(eocdIndex + 12)
  let centralDirectoryOffset = tail.readUInt32LE(eocdIndex + 16)
  let centralDirectoryEnd = eocdPosition

  const needsZip64 =
    centralDirectorySize === 0xffffffff ||
    centralDirectoryOffset === 0xffffffff ||
    tail.readUInt16LE(eocdIndex + 10) === 0xffff

  if (needsZip64) {
    const locatorPosition =
      eocdPosition - ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE
    if (locatorPosition < 0) {
      return undefined
    }
    const locator = readFileSlice(
      archivePath,
      locatorPosition,
      ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE
    )
    if (
      locator.length < ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE ||
      locator.readUInt32LE(0) !==
        ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIGNATURE
    ) {
      return undefined
    }

    // The locator offset is relative to the start of the embedded archive in
    // these bundles, so locate the zip64 EOCD record right before the locator.
    const searchLength = Math.min(locatorPosition, EMBEDDED_ZIP_TRAILER_SIZE)
    const search = readFileSlice(
      archivePath,
      locatorPosition - searchLength,
      searchLength
    )
    const zip64Position = findZip64EndRecord(
      archivePath,
      search,
      locatorPosition - searchLength,
      locatorPosition
    )
    if (zip64Position === undefined) {
      return undefined
    }

    const record = readFileSlice(
      archivePath,
      zip64Position,
      ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE
    )
    if (record.length < ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE) {
      return undefined
    }
    centralDirectorySize = Number(record.readBigUInt64LE(40))
    centralDirectoryOffset = Number(record.readBigUInt64LE(48))
    centralDirectoryEnd = zip64Position
  }

  const offset =
    centralDirectoryEnd - centralDirectorySize - centralDirectoryOffset
  if (offset <= 0 || offset >= size) {
    return undefined
  }

  const localHeader = readFileSlice(archivePath, offset, 4)
  if (
    localHeader.length < 4 ||
    localHeader.readUInt32LE(0) !== ZIP_LOCAL_FILE_SIGNATURE
  ) {
    return undefined
  }

  // The installer markers sit at the end of the central directory, so a
  // bounded tail is enough and keeps huge archives from being fully buffered.
  const tailSize = Math.min(centralDirectorySize, EMBEDDED_ZIP_TRAILER_SIZE)
  const centralDirectoryTail = readFileSlice(
    archivePath,
    centralDirectoryEnd - tailSize,
    tailSize
  )

  return { offset, centralDirectoryTail }
}

function findZip64EndRecord(
  archivePath: string,
  search: Buffer,
  searchStart: number,
  locatorPosition: number
): number | undefined {
  for (let index = search.length - 4; index >= 0; index--) {
    if (
      search.readUInt32LE(index) !== ZIP64_END_OF_CENTRAL_DIRECTORY_SIGNATURE
    ) {
      continue
    }
    const position = searchStart + index
    const record = readFileSlice(
      archivePath,
      position,
      ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE
    )
    if (record.length < ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE) {
      continue
    }
    const recordSize = Number(record.readBigUInt64LE(4))
    if (position + 12 + recordSize === locatorPosition) {
      return position
    }
  }
  return undefined
}

function isMojoSetupBundle(embedded: EmbeddedZip): boolean {
  return MOJOSETUP_ENTRY_NAMES.some((name) =>
    embedded.centralDirectoryTail.includes(name)
  )
}

function copyFileFrom(
  source: string,
  destination: string,
  start: number
): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    const reader = createReadStream(source, { start })
    const writer = createWriteStream(destination)
    const fail = (error: Error) => {
      reader.destroy()
      writer.destroy()
      reject(error)
    }
    reader.on('error', fail)
    writer.on('error', fail)
    writer.on('close', resolvePromise)
    reader.pipe(writer)
  })
}

/**
 * Extract the game payload from a MojoSetup self-extracting installer.
 * Returns false when the file is not one of those bundles.
 */
export async function extractMojoSetupBundle(
  archivePath: string,
  destination: string
): Promise<boolean> {
  const embedded = locateEmbeddedZip(archivePath)
  if (!embedded || !isMojoSetupBundle(embedded)) {
    return false
  }

  mkdirSync(destination, { recursive: true })
  const payloadPath = `${archivePath}.payload.zip`
  logInfo(
    [`Extracting embedded MojoSetup payload from ${archivePath}`],
    LogPrefix.HumbleBundle
  )

  try {
    await copyFileFrom(archivePath, payloadPath, embedded.offset)
    await extractZip(payloadPath, destination, {
      stripPrefix: MOJOSETUP_PAYLOAD_PREFIX
    })
  } finally {
    try {
      unlinkSync(payloadPath)
    } catch {
      // already gone
    }
  }

  return true
}

export function extractZip(
  archivePath: string,
  destination: string,
  options: ExtractZipOptions = {}
): Promise<void> {
  const stripPrefix = options.stripPrefix?.replace(/\\/g, '/')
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
        let entryName = entry.fileName.replace(/\\/g, '/')

        if (stripPrefix) {
          if (!entryName.startsWith(stripPrefix)) {
            zipFile.readEntry()
            return
          }
          entryName = entryName.slice(stripPrefix.length)
          if (!entryName) {
            zipFile.readEntry()
            return
          }
        }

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
