#!/usr/bin/env node
// Pack the root dsh-pstack plugin into playground/vendor/dsh-pstack.tgz for profile.packages.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PLUGIN_TARBALL_NAME = "dsh-pstack.tgz";

export function packPluginTarball(options: { repoDir?: string; vendorDir?: string } = {}): string {
  const playgroundDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const repoDir = options.repoDir ?? resolve(playgroundDir, "..");
  const vendorDir = options.vendorDir ?? join(playgroundDir, "vendor");
  const tarball = join(vendorDir, PLUGIN_TARBALL_NAME);
  const packCommand = process.env.PLAYGROUND_PACK_COMMAND ?? "pnpm";

  if (!existsSync(join(repoDir, "dist", "index.mjs"))) {
    throw new Error("dist/index.mjs is missing; run `vp run build` before packing");
  }

  const { name, version } = JSON.parse(readFileSync(join(repoDir, "package.json"), "utf8")) as {
    name: string;
    version: string;
  };

  mkdirSync(vendorDir, { recursive: true });
  // Only drop earlier dsh-pstack tarballs; keep third-party tarballs such as @changfenhuang/dsh-genui.
  for (const entry of readdirSync(vendorDir)) {
    if (entry.startsWith("dsh-pstack") && entry.endsWith(".tgz")) {
      rmSync(join(vendorDir, entry), { force: true });
    }
  }

  const result = spawnSync(
    packCommand,
    ["pack", "--ignore-scripts", "--pack-destination", vendorDir],
    { cwd: repoDir, encoding: "utf8" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`pack-plugin: ${packCommand} pack failed: ${result.stderr || result.stdout}`);
  }

  const produced = join(vendorDir, `${name}-${version}.tgz`);
  if (!existsSync(produced)) {
    throw new Error(`pack-plugin: expected tarball missing: ${produced}`);
  }
  renameSync(produced, tarball);
  return tarball;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const tarball = packPluginTarball();
    console.log(`pack-plugin: wrote ${tarball}`);
  } catch (error) {
    console.error(`pack-plugin: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
