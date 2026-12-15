import { hash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { Variant } from "../types.ts";
import { VARIANTS } from "../types.ts";
import { isolatedRootDirectory, workersDirectory } from "../shared/paths.ts";
import { isManualEnvironment } from "../scenario/environments.ts";
import { isValidScenarioId } from "../scenario/id.ts";
import { CONTAINER_LAYOUT } from "../container/layout.ts";

/** The runtime directory pair every worker child inherits. */
export function runtimeEnv(paths: WorkerPaths): Record<string, string> {
  // These paths stay under the ignored .workspace tree; the container only sees /dsh.
  const runtime = join(paths.isolatedRoot, "xdg-runtime");
  const tmp = join(paths.isolatedRoot, "tmp");
  mkdirSync(runtime, { recursive: true });
  mkdirSync(tmp, { recursive: true });
  chmodSync(runtime, 0o700);
  return { XDG_RUNTIME_DIR: runtime, TMPDIR: tmp };
}

export interface WorkerPaths {
  id: string;
  environmentId: string;
  /** The variant this worker belongs to: native and adapted never share a directory. */
  variant: Variant;
  /** Host-side lookup by id, never mounted into the container. */
  root: string;
  /** Parent of the worker's isolated mounts. */
  isolatedRoot: string;
  home: string;
  workspaceRoot: string;
  nativeMount: string;
  urlFile: string;
  logFile: string;
  /** Deterministic container name; DockerSandbox owns the lifecycle. */
  containerName: string;
  /** Fixed paths used by DSH inside the container. */
  containerHome: string;
  containerWorkspace: string;
  containerNative: string;
  containerTmp: string;
  containerRuntime: string;
}

export function workerPaths(id: string, environmentId: string, variant: Variant): WorkerPaths {
  if (!/^[a-z0-9-]+$/.test(environmentId))
    throw new Error(`invalid environment id: ${environmentId}`);
  if (!isValidScenarioId(id)) throw new Error(`invalid worker id: ${id}`);
  const root = join(workersDirectory(), variant, environmentId, id);
  // Scope Docker names to the worktree and keep scenario ids out of mounts and pnpm metadata.
  const manual = isManualEnvironment(environmentId);
  const key = hash("sha256", root).slice(0, 24);
  const isolatedRoot = join(isolatedRootDirectory(), variant, environmentId, manual ? id : key);
  return {
    id,
    environmentId,
    variant,
    root,
    isolatedRoot,
    home: join(manual ? root : isolatedRoot, "home"),
    workspaceRoot: join(isolatedRoot, "workspace"),
    nativeMount: join(isolatedRoot, "native"),
    urlFile: join(root, "web-url.txt"),
    logFile: join(root, "web.log"),
    containerName: `dsh-playground-${variant}-${environmentId}-${key}`,
    containerHome: CONTAINER_LAYOUT.home,
    containerWorkspace: CONTAINER_LAYOUT.workspace,
    containerNative: CONTAINER_LAYOUT.native,
    containerTmp: CONTAINER_LAYOUT.tmp,
    containerRuntime: CONTAINER_LAYOUT.runtime,
  };
}

/** Keep the lock outside both reset targets. SQLite releases it even after an interrupted CLI. */
export function lockWorker(paths: WorkerPaths): DatabaseSync {
  mkdirSync(dirname(paths.root), { recursive: true });
  const lock = new DatabaseSync(`${paths.root}.lock`, { timeout: 0 });
  try {
    lock.exec("BEGIN IMMEDIATE");
    return lock;
  } catch (error) {
    lock.close();
    throw new Error(`worker ${paths.id} is busy or unavailable: ${String(error)}`, {
      cause: error,
    });
  }
}

export function resetWorker(paths: WorkerPaths): void {
  rmSync(paths.root, { recursive: true, force: true });
  rmSync(paths.isolatedRoot, { recursive: true, force: true });
}

export interface WorkerFilter {
  variant?: Variant;
  environmentId?: string;
}

export function listWorkers(filter: WorkerFilter = {}): WorkerPaths[] {
  const root = workersDirectory();
  if (!existsSync(root)) return [];
  const variants = filter.variant ? [filter.variant] : VARIANTS;
  const workers: WorkerPaths[] = [];
  for (const variant of variants) {
    const variantRoot = join(root, variant);
    if (!existsSync(variantRoot) || !statSync(variantRoot).isDirectory()) continue;
    const environments = filter.environmentId ? [filter.environmentId] : readdirSync(variantRoot);
    for (const environmentId of environments) {
      const directory = join(variantRoot, environmentId);
      if (!existsSync(directory) || !statSync(directory).isDirectory()) continue;
      for (const name of readdirSync(directory)) {
        if (!isValidScenarioId(name) || !statSync(join(directory, name)).isDirectory()) continue;
        const paths = workerPaths(name, environmentId, variant);
        if (existsSync(paths.home)) workers.push(paths);
      }
    }
  }
  return workers;
}
