/** Host platform flag shared by worker helpers. */
export const IS_WINDOWS = process.platform === "win32";

export function hostCommandShell(): boolean {
  return IS_WINDOWS;
}
