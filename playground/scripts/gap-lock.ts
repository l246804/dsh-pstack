#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadPlaygroundConfig, loadScenarios } from "dsh-web-profile-playground";
import { parseOptions } from "../../scripts/lib/cli.ts";
import {
  expectedGapLock,
  gapCoverageProblems,
  gapLockProblems,
  type GapLock,
  type LockedGap,
} from "./gap-lock-rules.ts";

const options = parseOptions({
  write: { type: "boolean", default: false },
  check: { type: "boolean", default: false },
});
if (options.write === options.check) {
  console.error("usage: gap-lock.ts --write | --check");
  process.exit(1);
}

const repoRoot = resolve(import.meta.dirname, "..", "..");
const gapsFile = resolve(repoRoot, "native", "gaps.json");
const lockFile = resolve(import.meta.dirname, "..", "scenarios", "gap-lock.json");
const gaps = (JSON.parse(readFileSync(gapsFile, "utf8")) as { gaps: LockedGap[] }).gaps;
const config = await loadPlaygroundConfig({
  cwd: repoRoot,
  configFile: resolve(import.meta.dirname, "..", "playground.config.ts"),
});
const scenarios = await loadScenarios(config);
const coverage = gapCoverageProblems(scenarios, gaps);
if (coverage.length > 0) {
  for (const problem of coverage) console.error(`FAIL ${problem}`);
  process.exit(1);
}

if (options.write) {
  writeFileSync(lockFile, `${JSON.stringify(expectedGapLock(gaps), null, 2)}\n`);
  console.log("gap-lock: wrote " + lockFile);
} else {
  if (!existsSync(lockFile)) {
    console.error("missing " + lockFile + "; run vpx playground/scripts/gap-lock.ts --write");
    process.exit(1);
  }
  const lock = JSON.parse(readFileSync(lockFile, "utf8")) as GapLock;
  const problems = gapLockProblems(gaps, lock);
  for (const problem of problems) console.error(`FAIL ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log("gap-lock is up to date.");
}
