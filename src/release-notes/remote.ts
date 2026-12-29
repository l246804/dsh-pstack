/** Remote descriptors for release-notes status, documents, and acknowledgement. */

import type { RemoteResult } from "@deepseek-ai/dsh-typert-protocol";
import { codec, directMethods, parameter, remoteInfo } from "../lib/typert-method.ts";
import {
  parseAcknowledgeRequest,
  parseAcknowledgeResult,
  parseReadNotesRequest,
  parseReleaseNoteDocuments,
  parseReleaseStatus,
  type ReleaseNoteDocument,
  type ReleaseStatus,
} from "./wire.ts";

export const RELEASE_NOTES_SERVICE = "pstackReleaseNotes";

export interface PstackReleaseNotesNamespace {
  readonly pstackReleaseNotes: {
    getReleaseStatus(): Promise<RemoteResult<ReleaseStatus>>;
    readReleaseNotes(request: {
      readonly versions: readonly string[];
    }): Promise<RemoteResult<readonly ReleaseNoteDocument[]>>;
    acknowledgeRelease(request: { readonly version: string }): Promise<
      RemoteResult<{
        readonly recorded: boolean;
        readonly lastSeenVersion: string | null;
      }>
    >;
  };
}

const method = directMethods(RELEASE_NOTES_SERVICE);

export const pstackReleaseNotesRemote = remoteInfo([
  method("getReleaseStatus", codec("PstackReleaseStatus", parseReleaseStatus)),
  method("readReleaseNotes", codec("PstackReleaseNoteDocuments", parseReleaseNoteDocuments), [
    parameter("request", "PstackReadReleaseNotesRequest", parseReadNotesRequest),
  ]),
  method("acknowledgeRelease", codec("PstackAcknowledgeReleaseResult", parseAcknowledgeResult), [
    parameter("request", "PstackAcknowledgeReleaseRequest", parseAcknowledgeRequest),
  ]),
]);
