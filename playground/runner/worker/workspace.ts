import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import type { WorkspaceFixture } from "../types.ts";
import type { WorkerPaths } from "./worker.ts";
import { REPOSITORY_ROOT } from "../shared/paths.ts";

function inside(root: string, path: string): string {
  const target = resolve(root, path);
  const diff = relative(root, target);
  if (!diff || isAbsolute(path) || isAbsolute(diff) || diff.split(sep)[0] === "..") {
    throw new Error(`fixture path escapes root: ${path}`);
  }
  return target;
}

/** Run only in a fresh worker, before its first boot. Never overwrite prepared state. */
export function materializeWorkspace(paths: WorkerPaths, fixture: WorkspaceFixture = {}): void {
  mkdirSync(paths.workspaceRoot, { recursive: true });
  function write(root: string, path: string, data: string | Buffer) {
    const target = inside(root, path);
    let parent = root;
    for (const part of relative(root, dirname(target)).split(sep).filter(Boolean)) {
      parent = resolve(parent, part);
      if (lstatSync(parent, { throwIfNoEntry: false })?.isSymbolicLink())
        throw new Error(`fixture parent is a symlink: ${path}`);
      mkdirSync(parent, { recursive: true });
    }
    writeFileSync(target, data, { flag: "wx" });
  }
  for (const [path, content] of Object.entries(fixture.files ?? {})) {
    write(paths.workspaceRoot, path, content);
  }
  for (const [path, asset] of Object.entries(fixture.assets ?? {})) {
    const { source, root } =
      typeof asset === "string" ? { source: asset, root: "workspace" } : asset;
    if (root !== "home" && root !== "workspace") throw new Error(`unknown fixture root: ${root}`);
    const origin = realpathSync(inside(REPOSITORY_ROOT, source));
    inside(REPOSITORY_ROOT, relative(REPOSITORY_ROOT, origin));
    write(root === "home" ? paths.home : paths.workspaceRoot, path, readFileSync(origin));
  }
}
