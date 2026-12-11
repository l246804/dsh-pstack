import { existsSync, mkdirSync, readFileSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import {
  isFixtureRoot,
  type BehaviorScenario,
  type FixtureRoot,
  type ScenarioAsset,
} from "../types.ts";
import type { WorkerPaths } from "./worker.ts";
import { REPOSITORY_ROOT } from "../shared/paths.ts";
import { restorePstackSettings } from "./home.ts";

/** The roots one scenario may place fixture files into. */
export interface FixtureRoots {
  /** The scenario's own workspace, mounted for the tested session. */
  workspace: string;
  /** The worker home, where the session reads `$DSH_HOME` state. */
  home: string;
}

/** Home destinations written by the last scenario, so the next one can remove them. */
const PLACED_HOME_ASSETS_FILE = "placed-home-assets.json";

/** Whether `target` is the root itself or outside it. A leading `..` segment escapes; `..foo` does not. */
function escapesRoot(base: string, target: string): boolean {
  const inside = relative(base, target);
  return inside === "" || inside.split(sep)[0] === ".." || isAbsolute(inside);
}

/**
 * Resolve a fixture destination under one root. A destination that points at the root
 * itself or leaves it is a scenario-definition error, not a runtime condition.
 */
export function fixtureTarget(
  roots: FixtureRoots,
  destination: string,
  root: FixtureRoot = "workspace",
): string {
  const base = roots[root];
  const target = resolve(base, destination);
  if (escapesRoot(base, target)) {
    throw new Error(`fixture path escapes the ${root} root: ${destination}`);
  }
  return target;
}

/** Normalize one asset entry; a bare string means a workspace-rooted source. */
export function parseScenarioAsset(value: string | ScenarioAsset): ScenarioAsset & {
  root: FixtureRoot;
} {
  const asset = typeof value === "string" ? { source: value } : value;
  if (asset.source.trim() === "") throw new Error("scenario asset has no source");
  const root = asset.root ?? "workspace";
  if (!isFixtureRoot(root)) throw new Error(`scenario asset has unknown root: ${String(root)}`);
  return { source: asset.source, root };
}

function placedHomeAssetsFile(paths: WorkerPaths): string {
  return join(paths.root, PLACED_HOME_ASSETS_FILE);
}

function pruneEmptyParents(from: string, stop: string): void {
  let directory = dirname(from);
  while (directory.startsWith(`${stop}/`) && directory !== stop) {
    try {
      rmdirSync(directory);
    } catch {
      return;
    }
    directory = dirname(directory);
  }
}

/** Remove the home files the previous scenario placed, and their now-empty directories. */
export function clearPlacedHomeAssets(paths: WorkerPaths, roots: FixtureRoots): void {
  const file = placedHomeAssetsFile(paths);
  if (!existsSync(file)) return;
  const placed = JSON.parse(readFileSync(file, "utf8")) as string[];
  for (const destination of placed) {
    const target = fixtureTarget(roots, destination, "home");
    rmSync(target, { force: true });
    pruneEmptyParents(target, roots.home);
  }
  rmSync(file, { force: true });
}

function writeFixture(target: string, content: string | Buffer): void {
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

/**
 * Build one scenario's workspace from its inline files and repository assets. Inline
 * files always land in the workspace; an asset lands in its declared root. Home assets
 * are removed again before the next scenario, and may never overwrite prepared worker
 * state: configuration the worker owns belongs in the home patch, not in a scenario.
 */
export function materializeWorkspace(paths: WorkerPaths, scenario: BehaviorScenario): string {
  const roots: FixtureRoots = {
    workspace: join(paths.workspaceRoot, scenario.id),
    home: paths.home,
  };
  clearPlacedHomeAssets(paths, roots);
  restorePstackSettings(paths);
  rmSync(roots.workspace, { recursive: true, force: true });
  mkdirSync(roots.workspace, { recursive: true });

  for (const [destination, content] of Object.entries(scenario.workspace.files)) {
    writeFixture(fixtureTarget(roots, destination), content);
  }

  const placedHome: string[] = [];
  for (const [destination, value] of Object.entries(scenario.workspace.assets ?? {})) {
    const asset = parseScenarioAsset(value);
    const source = resolve(REPOSITORY_ROOT, asset.source);
    if (escapesRoot(REPOSITORY_ROOT, source)) {
      throw new Error(`scenario fixture escapes the repository: ${asset.source}`);
    }
    if (!existsSync(source)) throw new Error(`scenario fixture is missing: ${asset.source}`);
    const target = fixtureTarget(roots, destination, asset.root);
    if (asset.root === "home" && existsSync(target)) {
      throw new Error(`scenario home asset would overwrite prepared worker state: ${destination}`);
    }
    writeFixture(target, readFileSync(source));
    if (asset.root === "home") placedHome.push(destination);
  }
  if (placedHome.length > 0) {
    mkdirSync(dirname(placedHomeAssetsFile(paths)), { recursive: true });
    writeFileSync(placedHomeAssetsFile(paths), `${JSON.stringify(placedHome, null, 2)}\n`);
  }
  return roots.workspace;
}
