import { tmpdir } from 'os'
import { join } from 'path'

/** Aurelia's Windows marker: temp, pipe-named. */
export function windowsDaemonInfoPath(
  pipe: string,
  env: NodeJS.ProcessEnv = process.env
): string {
  // Rust's temp_dir checks TMP first
  const temp = env.TMP || env.TEMP || tmpdir()
  return join(temp, `${pipe.replace(/[^A-Za-z0-9.-]/gu, '-')}.info`)
}
