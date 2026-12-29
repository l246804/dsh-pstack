#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseOptions } from "./lib/cli.ts";

import {
  COMPATIBILITY_FILES,
  README_FILES,
  prepareCompatibility,
  publishedCompatibility,
  verifyCompatibility,
  type CompatibilityCheck,
  type MetadataFile,
  type ReleaseMetadata,
} from "./lib/compatibility.ts";
import { updateReadmeBadges, verifyReadmeBadges } from "./lib/readme-badges.ts";

export type { ReleaseMetadata } from "./lib/compatibility.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;

export const RELEASE_METADATA_FILES = COMPATIBILITY_FILES;

interface Manifest {
  version?: string;
  engines?: { dsh?: string };
}

interface Baseline {
  pstackVersion?: string;
}

export interface ReleaseMetadataSync {
  addedRow: boolean;
  releases: string[];
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(join(ROOT, path), "utf8"));
}

export function releaseMetadata(read = readJson): ReleaseMetadata {
  const manifest = read("package.json") as Manifest;
  const baseline = read("native/upstream.lock.json") as Baseline;
  const version = manifest.version;
  const dshRange = manifest.engines?.dsh;
  const pstackVersion = baseline.pstackVersion;
  if (typeof version !== "string" || !VERSION.test(version)) {
    throw new Error(`package.json has an invalid release version: ${version}`);
  }
  if (typeof dshRange !== "string" || dshRange.trim() === "") {
    throw new Error("package.json must declare engines.dsh");
  }
  if (typeof pstackVersion !== "string" || !VERSION.test(pstackVersion)) {
    throw new Error(`native/upstream.lock.json has an invalid pstackVersion: ${pstackVersion}`);
  }
  return { version, dshRange, pstackVersion };
}

function writeFiles(files: readonly MetadataFile[], root: string): void {
  for (const { file, text } of files) writeFileSync(join(root, file), text);
}

/** Development sync: current DSH range and latest released pstack; tables stay untouched. */
export function syncMetadata(metadata = releaseMetadata(), root = ROOT): void {
  const published = publishedCompatibility(root);
  const badges = { dshRange: metadata.dshRange, pstackVersion: published.pstackVersion };
  const files = README_FILES.map((file) => ({
    file,
    text: updateReadmeBadges(readFileSync(join(root, file), "utf8"), badges, file),
  }));
  writeFiles(files, root);
}

export function previewReleaseMetadata(
  metadata = releaseMetadata(),
  root = ROOT,
): { readonly addedRow: boolean; readonly releases: string[]; readonly files: MetadataFile[] } {
  const update = prepareCompatibility(metadata, root);
  const badges = { dshRange: metadata.dshRange, pstackVersion: update.pstackVersion };
  const files = update.files.map(({ file, text }) => ({
    file,
    text: README_FILES.includes(file) ? updateReadmeBadges(text, badges, file) : text,
  }));
  return { addedRow: update.addedRow, releases: update.releases, files };
}

export function syncReleaseMetadata(
  metadata = releaseMetadata(),
  root = ROOT,
): ReleaseMetadataSync {
  const preview = previewReleaseMetadata(metadata, root);
  writeFiles(preview.files, root);
  return { addedRow: preview.addedRow, releases: preview.releases };
}

export function verifyMetadata(metadata = releaseMetadata(), root = ROOT): CompatibilityCheck {
  const published = publishedCompatibility(root);
  const badges = { dshRange: metadata.dshRange, pstackVersion: published.pstackVersion };
  for (const file of README_FILES) {
    verifyReadmeBadges(readFileSync(join(root, file), "utf8"), badges, file);
  }
  return verifyCompatibility(metadata, published);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { check } = parseOptions({ check: { type: "boolean" } });
  const metadata = releaseMetadata();
  if (check) {
    const result = verifyMetadata(metadata);
    console.log(
      result.pending
        ? `README badges current; DSH ${metadata.dshRange} will be added to compatibility tables on release.`
        : `Release metadata current for ${result.releases.join("、")}.`,
    );
  } else {
    syncMetadata(metadata);
    console.log("README badges synced; compatibility tables are maintained by the release hook.");
  }
}
