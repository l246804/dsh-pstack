import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type {
  WorkspaceDomainState,
  WorkspaceId,
  WorkspaceRecord,
} from "@deepseek-ai/dsh-workspace";
import type { WorkerPaths } from "../worker/worker.ts";
export interface WorkspaceRegistration {
  dirs: Record<string, string>;
  defaultId: string;
  defaultTitle: string;
}

interface WorkspaceStore {
  unit: { name: string; version: number };
  global: WorkspaceDomainState;
  tables: { workspaces: Record<string, WorkspaceRecord> };
}

/**
 * The DSH workspace-store generation this runner writes. DSH owns this file; a version
 * bump is a contract change, so prepare fails with the numbers instead of writing a
 * record the Host may reject and leaving the worker without a default workspace.
 */
const WORKSPACE_STORE_VERSION = 2;

function workspaceStoreFile(paths: WorkerPaths): string {
  return join(paths.home, "storages/workspace.json");
}

function readWorkspaceStoreFile(paths: WorkerPaths): WorkspaceStore {
  const file = workspaceStoreFile(paths);
  const store = JSON.parse(readFileSync(file, "utf8")) as WorkspaceStore;
  if (store.unit?.name !== "workspace" || store.unit.version !== WORKSPACE_STORE_VERSION) {
    throw new Error(
      `${file} is workspace store ${store.unit?.name ?? "?"} version ${store.unit?.version ?? "?"}; this runner writes version ${WORKSPACE_STORE_VERSION}`,
    );
  }
  return store;
}

export function registerWorkspaces(
  paths: WorkerPaths,
  scenarioIds: string[],
): WorkspaceRegistration {
  const ids = [...new Set(scenarioIds)].sort();
  if (ids.length === 0) ids.push("playground");
  mkdirSync(paths.workspaceRoot, { recursive: true });
  const storeFile = workspaceStoreFile(paths);
  mkdirSync(dirname(storeFile), { recursive: true });
  const now = new Date().toISOString();
  const dirs: Record<string, string> = {};
  const store: WorkspaceStore = existsSync(storeFile)
    ? readWorkspaceStoreFile(paths)
    : {
        unit: { name: "workspace", version: WORKSPACE_STORE_VERSION },
        global: {
          initialized: true,
          workspaceIds: [],
          archivedSessionIds: [],
          pinnedSessionIds: [],
        },
        tables: { workspaces: {} },
      };
  const tables = store.tables.workspaces;
  const workspaceIds = store.global.workspaceIds;
  for (const id of ids) {
    const path = join(paths.workspaceRoot, id);
    const containerPath = join(paths.containerWorkspace, id);
    mkdirSync(path, { recursive: true });
    dirs[id] = path;
    if (Object.values(tables).some((workspace) => workspace.path === containerPath)) continue;
    const workspaceId = crypto.randomUUID() as WorkspaceId;
    workspaceIds.push(workspaceId);
    tables[workspaceId] = {
      path: containerPath,
      title: id,
      sessionIds: [],
      createdAt: now,
      updatedAt: now,
    };
  }
  const defaultId =
    workspaceIds.find((id) => id === store.global.defaultWorkspaceId) ?? workspaceIds[0]!;
  store.global.defaultWorkspaceId = defaultId;
  writeFileSync(storeFile, `${JSON.stringify(store, null, 2)}\n`);
  return {
    dirs,
    defaultId,
    defaultTitle: tables[defaultId]!.title,
  };
}

export function setDefaultWorkspace(paths: WorkerPaths, scenarioId: string): void {
  const file = workspaceStoreFile(paths);
  const store = readWorkspaceStoreFile(paths);
  const entry = Object.entries(store.tables.workspaces).find(
    ([, workspace]) => workspace.path === join(paths.containerWorkspace, scenarioId),
  );
  if (entry === undefined) {
    throw new Error(`workspace store has no scenario workspace: ${scenarioId}`);
  }
  store.global.defaultWorkspaceId = entry[0] as WorkspaceId;
  writeFileSync(file, `${JSON.stringify(store, null, 2)}\n`);
}

export function readWorkspaceStore(paths: WorkerPaths): {
  defaultTitle: string;
  workspaces: Array<{ path: string; title: string }>;
} {
  const store = readWorkspaceStoreFile(paths);
  const defaultId = store.global.defaultWorkspaceId;
  const defaultWorkspace = defaultId === undefined ? undefined : store.tables.workspaces[defaultId];
  if (defaultWorkspace === undefined) {
    throw new Error("workspace store has no default workspace");
  }
  return {
    defaultTitle: defaultWorkspace.title,
    workspaces: store.global.workspaceIds.map((id) => {
      const workspace = store.tables.workspaces[id];
      if (workspace === undefined) throw new Error(`workspace store is missing ${id}`);
      return workspace;
    }),
  };
}
