import { join } from "node:path";
import type { RuntimeConfig } from "../runner/types.ts";

export function runtimeFixture(
  root: string,
  overrides: Partial<RuntimeConfig> = {},
): RuntimeConfig {
  return {
    scenarioTimeoutMs: 600_000,
    turnTimeoutMs: 180_000,
    subagentTimeoutMs: 600_000,
    networkMode: "host",
    workerPortBase: 8080,
    workerCapacity: { coreHeadroom: 2, memoryFraction: 0.7, memoryPerWorkerGB: 1 },
    workspaceRoot: join(root, "workspace"),
    workersDir: join(root, "workers"),
    dockerBin: "docker",
    dshBin: "dsh",
    vpxBin: "vpx",
    pnpmBin: "pnpm",
    ...overrides,
  };
}
