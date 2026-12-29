#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { parseOptions } from "./lib/cli.ts";
import {
  buildGithubReleaseBody,
  checkReleaseNotesArchive,
  pendingReleaseVersion,
  readPackageVersion,
} from "./lib/release-notes.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const USAGE =
  "Usage: release-notes.ts --check | --github-release <path> [--version <version>] | --pending-version";

function main(): number {
  const options = parseOptions({
    check: { type: "boolean" },
    "github-release": { type: "string" },
    version: { type: "string" },
    "pending-version": { type: "boolean" },
  });
  const modes = [
    options.check === true,
    options["github-release"] !== undefined,
    options["pending-version"] === true,
  ].filter(Boolean).length;
  if (modes !== 1) {
    console.error(USAGE);
    return 1;
  }

  if (options.check === true) {
    const result = checkReleaseNotesArchive(ROOT);
    if (result.ok) {
      console.log(
        `Release notes OK: ${result.versions.length} version(s) checked (${result.versions.join(", ") || "none"}).`,
      );
      return 0;
    }
    for (const problem of result.problems) console.error(`error: ${problem}`);
    console.error(`Release notes check failed: ${result.problems.length} problem(s).`);
    return 1;
  }

  if (options["pending-version"] === true) {
    console.log(pendingReleaseVersion(ROOT));
    return 0;
  }

  const output = options["github-release"]!;
  const version = options.version ?? readPackageVersion(ROOT);
  const body = buildGithubReleaseBody(ROOT, version);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, body);
  console.log(`Wrote GitHub Release body for ${version} to ${output}.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error(`error: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
