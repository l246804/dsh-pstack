/** Business API and shared types for the pstack release-notes client surfaces. */

import type { ReleaseNoteDocument, ReleaseStatus } from "../../release-notes/wire.ts";
import type { ReleaseNotesLanguage } from "../../release-notes/format.ts";

export interface ReleaseNotesApi {
  getReleaseStatus(): Promise<ReleaseStatus>;
  readReleaseNotes(versions: readonly string[]): Promise<readonly ReleaseNoteDocument[]>;
  acknowledgeRelease(version: string): Promise<void>;
}

export function resolveDefaultLanguage(activeLocale: string): ReleaseNotesLanguage {
  return activeLocale.toLowerCase().startsWith("zh") ? "zh" : "en";
}

export function otherLanguage(language: ReleaseNotesLanguage): ReleaseNotesLanguage {
  return language === "zh" ? "en" : "zh";
}
