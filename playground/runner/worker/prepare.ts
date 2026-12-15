import { existsSync, mkdirSync, mkdtempDisposableSync } from "node:fs";
import { dirname, join } from "node:path";

import type { BehaviorScenario, Variant, PlaygroundConfig } from "../types.ts";
import {
  environmentMatrix,
  environmentOffset,
  isManualEnvironment,
} from "../scenario/environments.ts";

import { WORKER_PORT_STRIDE, WORKER_VARIANT_PORT_OFFSET } from "../container/layout.ts";
import {
  copyCredentials,
  mountNativeTree,
  writeHomePatch,
  writeRoleFile,
  writePstackSettings,
} from "./home.ts";
import { materializeWorkspace } from "./workspace.ts";
import { scenarioApplies } from "../scenario/applicability.ts";
import { loadProviderPlan } from "../config/provider.ts";
import {
  cloneInstalledProfile,
  ensureWebProfile,
  installPluginPackage,
  packPlugin,
} from "./profile.ts";
import { startWeb, stopWeb, webWorkersToStop } from "../container/index.ts";
import { lockWorker, resetWorker, workerPaths, type WorkerPaths } from "./worker.ts";

async function waitReachable(url: string): Promise<boolean> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(3000), redirect: "manual" });
      return true;
    } catch {
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
    }
  }
  return false;
}

export interface PrepareInput {
  variant: Variant;
  environment: string;
  scenarios: readonly BehaviorScenario[];
  config: PlaygroundConfig;
  port?: number;
  reset?: boolean;
}

export async function prepareWorkers(
  input: PrepareInput,
): Promise<Array<{ worker: WorkerPaths; url: string }>> {
  const { variant, config, scenarios, reset } = input;
  const matrix = environmentMatrix(input.environment);
  const manual = isManualEnvironment(matrix.id);
  if (manual && (variant !== "adapted" || scenarios.length))
    throw new Error("preview and ui require adapted without scenarios");
  if (!manual && !scenarios.length)
    throw new Error("select at least one scenario with --scenarios");
  if (new Set(scenarios.map((scenario) => scenario.id)).size !== scenarios.length)
    throw new Error("duplicate scenario");
  for (const scenario of scenarios) {
    if (!scenarioApplies(scenario, variant, matrix.id)) {
      throw new Error(`scenario ${scenario.id} does not run in ${variant}/${matrix.id}`);
    }
  }
  const plan = loadProviderPlan(config);
  const count = manual ? 1 : scenarios.length;
  const portStride = Math.max(WORKER_PORT_STRIDE, count);
  const variantPortOffset = variant === "adapted" ? Math.max(WORKER_VARIANT_PORT_OFFSET, count) : 0;
  const base =
    input.port ??
    config.runtime.workerPortBase + variantPortOffset + environmentOffset(matrix.id) * portStride;
  const jobs = (manual ? [undefined] : scenarios).map((scenario, index) => ({
    worker: workerPaths(scenario?.id ?? "w0", matrix.id, variant),
    scenario,
    port: base + index,
  }));
  if (!Number.isSafeInteger(base) || base < 1 || base + jobs.length - 1 > 65535)
    throw new Error("base port must leave room for every worker");

  // Reserve the entire batch before changing any worker, including during --reset.
  using locks = new DisposableStack();
  for (const { worker } of jobs) {
    locks.use(lockWorker(worker));
    if (!manual && !reset && (existsSync(worker.root) || existsSync(worker.isolatedRoot)))
      throw new Error(
        `${worker.id} already exists; review its evidence before rerunning with --reset`,
      );
  }

  const existing = jobs.map(({ worker }) => worker).filter((worker) => existsSync(worker.home));
  for (const worker of webWorkersToStop(existing)) stopWeb(worker);
  let installed: WorkerPaths | undefined;
  for (const { worker } of jobs) {
    if (reset) resetWorker(worker);
    mkdirSync(worker.root, { recursive: true });
    mkdirSync(worker.home, { recursive: true });
    if (variant === "native") mountNativeTree(worker);
    if (installed) cloneInstalledProfile(installed, worker);
    else {
      // Copy even the first scenario's profile to break hard links to the host pnpm store.
      using staging = manual
        ? undefined
        : mkdtempDisposableSync(join(worker.isolatedRoot, ".install-"));
      const source = staging ? { ...worker, home: staging.path } : worker;
      const tarball =
        variant === "adapted" ? packPlugin(join(dirname(worker.home), ".package")) : null;
      ensureWebProfile(source);
      if (tarball) installPluginPackage(source, tarball);
      for (const name of matrix.enabledPluginPackages) installPluginPackage(source, name);
      if (staging) cloneInstalledProfile(source, worker);
      installed = worker;
    }
  }
  for (const { worker, scenario } of jobs) {
    if (config.copyCredentials) copyCredentials(worker, config.credentialsFile);
    writeHomePatch(worker, plan, variant, config.runtime.networkMode, scenario);
    writeRoleFile(worker, config);
    writePstackSettings(worker, variant === "adapted", scenario?.settings);
    materializeWorkspace(worker, scenario?.workspace);
  }
  const started: Array<{ worker: WorkerPaths; url: string }> = [];
  try {
    for (const { worker, port } of jobs) {
      const { url } = await startWeb(worker, plan, port, config.runtime.networkMode);
      started.push({ worker, url });
      if (!(await waitReachable(url))) throw new Error(`worker ${worker.id} is unreachable`);
    }
    return started;
  } catch (error) {
    const errors = [error];
    const messages = [String(error)];
    for (const { worker } of started) {
      try {
        stopWeb(worker);
      } catch (stopError) {
        errors.push(stopError);
        messages.push(`could not stop ${worker.id}: ${String(stopError)}`);
      }
    }
    if (errors.length === 1) throw error;
    throw new AggregateError(errors, messages.join("\n"));
  }
}
