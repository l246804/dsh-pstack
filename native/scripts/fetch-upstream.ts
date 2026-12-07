#!/usr/bin/env node
/** Restore the upstream pin or select a new one from the same Git remote. */

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { git, resolveVersionCommit, versionAt } from "./lib/upstream.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const NATIVE = join(ROOT, "native");
const SCRATCH = join(ROOT, ".tmp", "fetch-upstream");
const RECEIPT = join(SCRATCH, "restored-pin");
const LOCK_FILE = join(NATIVE, "upstream.lock.json");
const TARGET = join(NATIVE, "upstream");
const TARGET_MANIFEST = join(TARGET, "plugin.json");
const DEFAULT_SOURCE = "https://github.com/cursor/plugins.git";

interface UpstreamPin {
  pstackVersion: string;
  commit: string;
  path: string;
  source: string;
}

const { values: args } = parseArgs({
  // Vite+ can forward a bare -- before task arguments.
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    version: { type: "string" },
    latest: { type: "boolean" },
    commit: { type: "string" },
  },
});

const updating = args.version !== undefined || args.latest === true;
if (args.commit !== undefined && !updating) {
  throw new Error("--commit requires --version or --latest");
}

const locked = existsSync(LOCK_FILE)
  ? (JSON.parse(readFileSync(LOCK_FILE, "utf8")) as UpstreamPin)
  : undefined;
const restore = updating ? undefined : locked;
const receipt = (pin: UpstreamPin): string => `${pin.commit}\n${pin.path}\n`;

if (
  restore &&
  existsSync(TARGET_MANIFEST) &&
  existsSync(RECEIPT) &&
  readFileSync(RECEIPT, "utf8") === receipt(restore) &&
  JSON.parse(readFileSync(TARGET_MANIFEST, "utf8")).version === restore.pstackVersion
) {
  console.log(`native/upstream already carries ${restore.pstackVersion}; nothing to fetch.`);
  process.exit(0);
}

const source = locked?.source ?? DEFAULT_SOURCE;
const path = locked?.path ?? "pstack";
const manifest = `${path}/plugin.json`;
mkdirSync(SCRATCH, { recursive: true });
const temporary = mkdtempSync(join(SCRATCH, "fetch-"));
try {
  const work = join(temporary, "checkout");
  git(["clone", "--filter=blob:none", "--no-checkout", "--", source, work], ROOT);

  const version =
    restore?.pstackVersion ?? args.version ?? versionAt(work, manifest, "origin/main");
  if (version === undefined) throw new Error(`origin/main carries no version in ${manifest}`);

  const commit =
    restore?.commit ??
    (args.commit === undefined
      ? resolveVersionCommit(work, manifest, version, "origin/main")
      : git(["rev-parse", "--verify", "--end-of-options", `${args.commit}^{commit}`], work).trim());
  const actualVersion = versionAt(work, manifest, commit);
  if (actualVersion !== version) {
    throw new Error(`commit ${commit} carries version ${actualVersion}, expected ${version}`);
  }

  const archive = join(temporary, "pstack.tar");
  const unpacked = join(temporary, "upstream");
  git(["archive", "--format=tar", "--output", archive, commit, "--", path], work);
  mkdirSync(unpacked);
  execFileSync("tar", [
    "-xf",
    archive,
    "-C",
    unpacked,
    "--strip-components",
    String(path.split("/").length),
  ]);
  rmSync(RECEIPT, { force: true });
  rmSync(TARGET, { recursive: true, force: true });
  renameSync(unpacked, TARGET);

  const pin: UpstreamPin = { pstackVersion: version, commit, path, source };
  if (!restore) writeFileSync(LOCK_FILE, `${JSON.stringify(pin, null, 2)}\n`);
  writeFileSync(RECEIPT, receipt(pin));
  console.log(`pinned ${path}@${version} at ${commit.slice(0, 10)} -> native/upstream/`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
