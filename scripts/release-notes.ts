#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { parseOptions, parseOptionsWithPositionals } from "./lib/cli.ts";
import {
  buildGithubReleaseBody,
  checkReleaseNotesArchive,
  pendingReleaseVersion,
  readPackageVersion,
} from "./lib/release-notes.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const USAGE =
  "Usage: release-notes.ts --check | --github-release <path> [--version <version>] | --pending-version | --dry-run [<version>] [--commit|--no-commit] [--tag|--no-tag] [--push|--no-push]";

async function runDryRun(args: readonly string[]): Promise<void> {
  const { values, positionals } = parseOptionsWithPositionals(
    {
      "dry-run": { type: "boolean" },
      release: { type: "string" },
      commit: { type: "boolean" },
      tag: { type: "boolean" },
      push: { type: "boolean" },
    },
    [...args],
  );
  const target = positionals[0];
  if (positionals.length > 1 || (target !== undefined && values.release !== undefined)) {
    throw new Error(`Usage: ${USAGE}`);
  }
  const [{ loadBumpConfig }, { planReleaseDryRun }] = await Promise.all([
    import("bumpp"),
    import("../bump.config.ts"),
  ]);
  const loaded = await loadBumpConfig(
    {
      release: (values.release ?? target)?.replace(/^v/, "") as
        | import("bumpp").VersionBumpOptions["release"]
        | undefined,
      commit: values.commit,
      tag: values.tag,
      push: values.push,
    },
    ROOT,
  );
  // Mirror bumpp's normalizeOptions: a commit is created if commit, tag or push is enabled.
  const tag = loaded.tag !== undefined && loaded.tag !== false;
  const push = Boolean(loaded.push);
  const commit = values.commit !== false || tag || push;
  for (const line of planReleaseDryRun({
    root: ROOT,
    newVersion: String(loaded.release ?? ""),
    currentVersion: readPackageVersion(ROOT),
    commit,
    tag,
    push,
  })) {
    console.log(line);
  }
}

async function main(): Promise<number> {
  if (process.argv.slice(2).includes("--dry-run")) {
    if (
      process.argv
        .slice(2)
        .some((arg) => ["--check", "--github-release", "--pending-version"].includes(arg))
    ) {
      console.error(USAGE);
      return 1;
    }
    await runDryRun(process.argv.slice(2));
    return 0;
  }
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
  process.exitCode = await main();
}
