import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parseOptions } from "./lib/cli.ts";
import { listPstackOverrides } from "./lib/pstack-overrides.ts";

const { write, check } = parseOptions({
  write: { type: "boolean", default: false },
  check: { type: "boolean", default: false },
});
if (write === check) throw new Error("Usage: vpx scripts/pstack-overrides.ts --check|--write");

const lockFile = new URL("../src/pstack-overrides/upstream.lock.json", import.meta.url);
const upstream = fileURLToPath(new URL("../native/upstream/", import.meta.url));
if (!existsSync(upstream)) throw new Error("Restore the pinned pstack with `vp run native:fetch`.");

const current = new Map<string, string>();
for (const path of listPstackOverrides()) {
  const source = join(upstream, path);
  if (!existsSync(source)) throw new Error(`Upstream removed the overridden file ${path}.`);
  current.set(path, createHash("sha256").update(readFileSync(source)).digest("hex"));
}

if (write) {
  writeFileSync(lockFile, `${JSON.stringify(Object.fromEntries(current), null, 2)}\n`);
} else {
  const locked = new Map<string, string>(
    Object.entries(JSON.parse(readFileSync(lockFile, "utf8"))),
  );
  const drift = [...new Set([...current.keys(), ...locked.keys()])].filter(
    (path) => current.get(path) !== locked.get(path),
  );
  if (drift.length > 0) {
    throw new Error(
      `Review the pstack overrides for these paths:\n${drift.join("\n")}\n` +
        "After review, run `vpx scripts/pstack-overrides.ts --write` and commit the lock.",
    );
  }
  console.log("Pstack overrides match the reviewed upstream files.");
}
