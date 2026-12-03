export function steamRuntimeForWrappers(
  isNative: boolean,
  steamRuntime: string[] | undefined
): string[] | undefined {
  return isNative && steamRuntime?.length ? [...steamRuntime] : undefined
}
