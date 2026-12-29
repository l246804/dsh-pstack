import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { defineConfig } from "bumpp";

import {
  RELEASE_METADATA_FILES,
  releaseMetadata,
  syncReleaseMetadata,
} from "./scripts/release-metadata.ts";
import {
  assertReleaseNotesForRelease,
  RELEASE_NOTES_DIR,
  releaseNotesFileName,
} from "./scripts/lib/release-notes.ts";

/** A local rehearsal that creates no release commit must not write release rows. */
export function shouldSyncReleaseMetadata(options: {
  readonly commit?: unknown;
  readonly tag?: unknown;
}): boolean {
  // bumpp creates a commit for a tag, a push, or an explicit commit; only the
  // commit option decides whether the hook's rewrites can land in one.
  return options.commit !== undefined;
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
