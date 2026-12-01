import { resolve } from "node:path";

import { defineConfig } from "bumpp";

import {
  RELEASE_METADATA_FILES,
  releaseMetadata,
  syncReleaseMetadata,
} from "./scripts/release-metadata.ts";

/** Sync the localized compatibility tables and README badges after the bump and before the release commit. */
export default defineConfig({
  files: ["package.json"],
  execute: (operation) => {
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
