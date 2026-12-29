import {
  accessSync,
  constants,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  statSync
} from 'node:fs'
import { basename, isAbsolute, join, resolve, sep } from 'node:path'

import { GameStatus } from 'common/types'

// Native Zoom games are spawned through callRunner with the app name as the
// abort id, so the kill handler can stop them. Wine games run under a shared
// prefix, which has to be shut down explicitly.
export function stopNeedsWineShutdown(isNative: boolean): boolean {
  return !isNative
}

export function stoppedGameStatus(appName: string): GameStatus {
  return { appName, runner: 'zoom', status: 'done' }
}

export interface NativeProcess {
  pid: number
  ppid: number
  cmdline: string[]
  cwd?: string
  executable?: string
}

function stripDeletedSuffix(path: string): string {
  return path.replace(/ \(deleted\)$/, '')
}

/**
 * Reads the process table from /proc. Only own processes are readable, which
 * is enough: the game runs as the same user as Heroic.
 */
export function readNativeProcesses(procRoot = '/proc'): NativeProcess[] {
  const processes: NativeProcess[] = []

  let entries: string[]
  try {
    entries = readdirSync(procRoot)
  } catch {
    return processes
  }

  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) {
      continue
    }

    const pid = Number(entry)
    const base = join(procRoot, entry)

    try {
      const status = readFileSync(join(base, 'status'), 'utf-8')
      const ppid = Number(/^PPid:\s+(\d+)$/m.exec(status)?.[1])
      if (!Number.isFinite(ppid)) {
        continue
      }

      const cmdline = readFileSync(join(base, 'cmdline'), 'utf-8')
        .split('\0')
        .filter(Boolean)

      let cwd: string | undefined
      try {
        cwd = readlinkSync(join(base, 'cwd'))
      } catch {
        // Process may have exited or belong to another user.
      }

      let executable: string | undefined
      try {
        executable = stripDeletedSuffix(readlinkSync(join(base, 'exe')))
      } catch {
        // Same as above.
      }

      processes.push({ pid, ppid, cmdline, cwd, executable })
    } catch {
      // Process vanished while we were reading it.
    }
  }

  return processes
}

function resolveArgument(argument: string, cwd?: string): string {
  return isAbsolute(argument)
    ? resolve(argument)
    : resolve(cwd ?? '/', argument)
}

function resolveExistingPath(path: string): string {
  try {
    return realpathSync(path)
  } catch {
    return resolve(path)
  }
}

function isRegularFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function isExecutableFile(path: string): boolean {
  try {
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

// Scripts can be run without the executable bit when they are handed to an
// interpreter, for example `bash /path/install/start.sh`.
const scriptInterpreters = new Set([
  'bash',
  'sh',
  'dash',
  'zsh',
  'ksh',
  'fish',
  'csh',
  'tcsh',
  'python',
  'python3',
  'perl',
  'ruby',
  'php',
  'node',
  'java',
  'mono',
  'love',
  'env'
])

function isScriptInterpreter(command: string | undefined): boolean {
  return Boolean(command && scriptInterpreters.has(basename(command)))
}

function isInsideInstallPath(path: string | undefined, installPath: string) {
  if (!path) {
    return false
  }

  return path === installPath || path.startsWith(`${installPath}${sep}`)
}

/**
 * Finds the native game's processes. Heroic aborts the direct child first, so
 * a launcher script may already be gone and its children reparented; matching
 * by executable path and script argument still finds them.
 */
export function findNativeGamePids(
  processes: NativeProcess[],
  executable: string,
  installPath: string
): number[] {
  const installDir = resolveExistingPath(installPath)
  const executablePath = resolveExistingPath(
    resolveArgument(executable, installDir)
  )

  const matches = (process: NativeProcess) => {
    const executableUnderInstall = process.executable
      ? resolveExistingPath(process.executable)
      : undefined
    if (isInsideInstallPath(executableUnderInstall, installDir)) {
      return true
    }

    const [argv0, argv1] = process.cmdline
    if (!argv0) {
      return false
    }

    for (const argument of [argv0, argv1]) {
      if (!argument) {
        continue
      }

      const resolved = resolveExistingPath(
        resolveArgument(argument, process.cwd)
      )
      if (
        resolved !== executablePath &&
        !isInsideInstallPath(resolved, installDir)
      ) {
        continue
      }

      if (!isRegularFile(resolved)) {
        continue
      }

      if (isExecutableFile(resolved) || isScriptInterpreter(argv0)) {
        return true
      }
    }

    if (
      process.cwd &&
      isInsideInstallPath(resolveExistingPath(process.cwd), installDir) &&
      isScriptInterpreter(argv0)
    ) {
      return true
    }

    return false
  }

  const roots = processes.filter(matches).map((process) => process.pid)
  if (!roots.length) {
    return []
  }

  const children = new Map<number, number[]>()
  for (const process of processes) {
    const siblings = children.get(process.ppid) ?? []
    siblings.push(process.pid)
    children.set(process.ppid, siblings)
  }

  const pids = new Set(roots)
  const queue = [...roots]
  while (queue.length) {
    const pid = queue.shift()!
    for (const child of children.get(pid) ?? []) {
      if (!pids.has(child)) {
        pids.add(child)
        queue.push(child)
      }
    }
  }

  return [...pids].sort((a, b) => a - b)
}

interface StopNativeGameOptions {
  readProcesses?: () => NativeProcess[]
  kill?: (pid: number, signal?: NodeJS.Signals) => void
}

/**
 * Terminates every process of a native Linux game. Returns the pids that were
 * signalled. A process that already exited is ignored.
 */
export function stopNativeGame(
  executable: string,
  installPath: string,
  options: StopNativeGameOptions = {}
): number[] {
  const readProcesses = options.readProcesses ?? readNativeProcesses
  const kill =
    options.kill ??
    ((pid: number, signal?: NodeJS.Signals) => process.kill(pid, signal))
  let pids: number[] = []
  try {
    pids = findNativeGamePids(readProcesses(), executable, installPath)
  } catch {
    // An unreadable process table must not keep the game stuck in playing.
    pids = []
  }

  const killed: number[] = []
  for (const pid of [...pids].reverse()) {
    if (pid === process.pid) {
      continue
    }

    try {
      kill(pid, 'SIGTERM')
      killed.push(pid)
    } catch {
      // Already gone.
    }
  }

  return killed
}
