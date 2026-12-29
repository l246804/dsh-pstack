import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { defineConfig } from "bumpp";

import {
  RELEASE_METADATA_FILES,
  previewReleaseMetadata,
  releaseMetadata,
  syncReleaseMetadata,
} from "./scripts/release-metadata.ts";
import {
  assertReleaseNotesForRelease,
  RELEASE_NOTES_DIR,
  releaseNotesFileName,
} from "./scripts/lib/release-notes.ts";

/**
 * In bumpp's execute hook, `options.commit` is normalized to an object whenever a
 * release commit will be created (including when only tag or push is enabled).
 */
export function shouldSyncReleaseMetadata(options: {
  readonly commit?: unknown;
  readonly tag?: unknown;
  readonly push?: unknown;
}): boolean {
  return options.commit !== undefined;
}

export function planReleaseDryRun(options: {
  readonly root: string;
  readonly newVersion: string;
  readonly currentVersion: string;
  readonly commit: boolean;
  readonly tag: boolean;
  readonly push: boolean;
}): string[] {
  const { root, newVersion, currentVersion, commit, tag, push } = options;
  assertReleaseNotesForRelease(root, newVersion, currentVersion);
  const metadata = releaseMetadata((path) => JSON.parse(readFileSync(join(root, path), "utf8")));
  const preview = previewReleaseMetadata(metadata, root);
  return [
    `Dry run: ${currentVersion} -> ${newVersion} (no files or git state changed)`,
    `  target notes: docs/releases/${releaseNotesFileName(newVersion, "en")} and .zh.md (committed and aligned)`,
    `  compatibility group for DSH ${metadata.dshRange}: ${preview.releases.join("、")} (${preview.addedRow ? "new group" : "updated"})`,
    `  release commit: ${commit ? `yes (chore: release v${newVersion})` : "no"}`,
    `  tag: ${tag ? `v${newVersion}` : "no"}`,
    `  push: ${push ? "yes (pushes branch and tag, triggering release workflow)" : "no"}`,
  ];
}

/** Sync the localized compatibility tables and README badges after the bump and before the release commit. */
export default defineConfig({
  files: ["package.json"],
  execute: (operation) => {
    if (!shouldSyncReleaseMetadata(operation.options)) return;
    const root = operation.options.cwd ?? process.cwd();
    const newVersion = operation.state.newVersion;
    const currentVersion = operation.state.currentVersion;
    assertReleaseNotesForRelease(root, newVersion, currentVersion);
    const metadata = releaseMetadata((path) => JSON.parse(readFileSync(join(root, path), "utf8")));
    const result = syncReleaseMetadata(metadata, root);
    const updatedFiles = new Set(operation.state.updatedFiles);
    for (const file of RELEASE_METADATA_FILES) updatedFiles.add(resolve(root, file));
    for (const language of ["en", "zh"] as const) {
      updatedFiles.add(
        resolve(root, RELEASE_NOTES_DIR, releaseNotesFileName(newVersion, language)),
      );
    }
    operation.update({ updatedFiles: [...updatedFiles] });
    console.log(
      `${result.addedRow ? "Added" : "Updated"} compatibility group for DSH ${metadata.dshRange}: ${result.releases.join("、")}.`,
    );
  },
});
