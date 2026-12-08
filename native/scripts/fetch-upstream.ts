#!/usr/bin/env node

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
import { parseOptions } from "../../scripts/lib/cli.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const NATIVE = join(ROOT, "native");
const SCRATCH = join(ROOT, ".tmp", "fetch-upstream");
const RECEIPT = join(SCRATCH, "restored-pin");
const LOCK_FILE = join(NATIVE, "upstream.lock.json");
const TARGET = join(NATIVE, "upstream");
const DEFAULT_SOURCE = "https://github.com/cursor/plugins.git";
const TARGET_MANIFEST = join(TARGET, "plugin.json");

interface UpstreamPin {
  pstackVersion: string;
  commit: string;
  path: string;
  source: string;
}

const { latest } = parseOptions({ latest: { type: "boolean" } });
const locked = existsSync(LOCK_FILE)
  ? (JSON.parse(readFileSync(LOCK_FILE, "utf8")) as UpstreamPin)
  : undefined;
const restore = latest ? undefined : locked;
const source = locked?.source ?? DEFAULT_SOURCE;
const path = locked?.path ?? "pstack";
const receipt = (pin: UpstreamPin): string => `${pin.commit}\n${pin.path}\n`;

if (
  restore &&
  existsSync(TARGET_MANIFEST) &&
  existsSync(RECEIPT) &&
  readFileSync(RECEIPT, "utf8") === receipt(restore) &&
  JSON.parse(readFileSync(TARGET_MANIFEST, "utf8")).version === restore.pstackVersion
) {
  console.log(`native/upstream already carries ${restore.pstackVersion}; nothing to fetch.`);
} else {
  fetchTree();
}

function fetchTree(): void {
  const manifest = `${path}/plugin.json`;
  mkdirSync(SCRATCH, { recursive: true });
  const temporary = mkdtempSync(join(SCRATCH, "fetch-"));
  try {
    const work = join(temporary, "checkout");
    execFileSync("git", ["clone", "--filter=blob:none", "--no-checkout", "--", source, work], {
      stdio: "inherit",
    });
    const git = (...args: string[]): string =>
      execFileSync("git", args, {
        cwd: work,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    const versionAt = (commit: string): string | undefined => {
      const object = git("ls-tree", "--format=%(objectname)", commit, "--", manifest);
      if (!object) return undefined;
      const { version } = JSON.parse(git("cat-file", "blob", object)) as { version?: unknown };
      return typeof version === "string" ? version : undefined;
    };

    let commit = restore?.commit ?? "origin/main";
    const version = versionAt(commit);
    if (!version) throw new Error(`No version in ${manifest} at ${commit}.`);
    if (restore) {
      if (version !== restore.pstackVersion) {
        throw new Error(
          `commit ${commit} carries version ${version}, expected ${restore.pstackVersion}`,
        );
      }
    } else {
      const history = git("log", "--first-parent", "--format=%H", "origin/main", "--", manifest);
      // Walk back through revisions that carry the current version.
      for (const revision of history.split("\n")) {
        if (versionAt(revision) !== version) break;
        commit = revision;
      }
    }

    const archive = join(temporary, "pstack.tar");
    const unpacked = join(temporary, "upstream");
    git("archive", "--output", archive, `${commit}:${path}`);
    mkdirSync(unpacked);
    execFileSync("tar", ["-xf", archive, "-C", unpacked], { stdio: "inherit" });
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
}
