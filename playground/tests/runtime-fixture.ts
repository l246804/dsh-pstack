import { join } from "node:path";
import type { RuntimeConfig } from "../runner/types.ts";

export function runtimeFixture(
  root: string,
  overrides: Partial<RuntimeConfig> = {},
): RuntimeConfig {
  return {
    networkMode: "host",
    workerPortBase: 8080,
    workspaceRoot: join(root, "workspace"),
    workersDir: join(root, "workers"),
    dockerBin: "docker",
    dshBin: "dsh",
    vpxBin: "vpx",
    pnpmBin: "pnpm",
    ...overrides,
  };
}
