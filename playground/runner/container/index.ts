import type { ProviderPlan } from "../config/provider.ts";
import type { WorkerPaths } from "../worker/worker.ts";
import { DockerSandbox, type StartedWeb } from "./docker.ts";
import type { NetworkMode } from "./spec.ts";

export { type StartedWeb, webWorkersToStop } from "./docker.ts";

const sandbox = new DockerSandbox();

export function startWeb(
  paths: WorkerPaths,
  plan: ProviderPlan,
  port: number,
  networkMode: NetworkMode,
): Promise<StartedWeb> {
  return sandbox.start(paths, plan, networkMode, port);
}

export function stopWeb(paths: WorkerPaths): void {
  sandbox.stop(paths);
}
