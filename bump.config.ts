import { resolve } from "node:path";

import { defineConfig } from "bumpp";

import {
  RELEASE_METADATA_FILES,
  releaseMetadata,
  syncReleaseMetadata,
} from "./scripts/release-metadata.ts";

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
    const metadata = releaseMetadata();
    const result = syncReleaseMetadata(metadata);
    const updatedFiles = new Set(operation.state.updatedFiles);
    for (const file of RELEASE_METADATA_FILES) updatedFiles.add(resolve(file));
    operation.update({ updatedFiles: [...updatedFiles] });
    console.log(
      `${result.addedRow ? "Added" : "Updated"} compatibility group for DSH ${metadata.dshRange}: ${result.releases.join("、")}.`,
    );
  },
});
