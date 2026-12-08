export function reportCliError(command: string, error: unknown): void {
  console.error(`[${command}] ERROR: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
