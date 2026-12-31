import { readFileSync } from "node:fs";
import { lockConfigurationFile } from "./config-lock.ts";

import { writeFileAtomically } from "../lib/atomic-write.ts";
import { pstackHomePaths } from "./home.ts";
import { isReleaseVersion } from "../release-notes/policy.ts";
import {
  DEFAULT_POTETO_CHECKPOINT_SETTINGS,
  normalizePotetoCheckpointSettings,
  type PotetoCheckpointSettings,
} from "../poteto/checkpoint-settings.ts";
import {
  DEFAULT_POTETO_CHECKPOINT_PROMPT,
  normalizePotetoCheckpointPrompt,
} from "../poteto/checkpoint-prompt.ts";

/** The whole settings document. */
export interface PstackSettings {
  readonly potetoDefault: boolean;
  readonly potetoCheckpoint: PotetoCheckpointSettings;
  /** Reminder text injected when a Poteto checkpoint fires. */
  readonly potetoCheckpointPrompt: string;
  readonly restrictSubagentModels: boolean;
  /** Newest release version whose notes the user has already seen. */
  readonly lastSeenReleaseVersion?: string;
}

/** Defaults used when the file is missing or corrupt. */
export const EMPTY_SETTINGS: PstackSettings = {
  potetoDefault: false,
  potetoCheckpoint: DEFAULT_POTETO_CHECKPOINT_SETTINGS,
  potetoCheckpointPrompt: DEFAULT_POTETO_CHECKPOINT_PROMPT,
  restrictSubagentModels: false,
};

/** Absolute path of the settings file for one DSH home. */
export function settingsFilePath(dshHome?: string): string {
  return pstackHomePaths(dshHome).settings;
}

/**
 * Read the settings document. A missing file is a fresh install; a corrupt file
 * falls back to {@link EMPTY_SETTINGS} so one bad write cannot break startup.
 * Every other I/O error still surfaces.
 */
export function readSettings(path: string = settingsFilePath()): PstackSettings {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return EMPTY_SETTINGS;
    throw error;
  }
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const lastSeenReleaseVersion = parsed["lastSeenReleaseVersion"];
    return {
      potetoDefault: parsed["potetoDefault"] === true,
      potetoCheckpoint: normalizePotetoCheckpointSettings(parsed["potetoCheckpoint"]),
      potetoCheckpointPrompt: normalizePotetoCheckpointPrompt(parsed["potetoCheckpointPrompt"]),
      restrictSubagentModels: parsed["restrictSubagentModels"] === true,
      ...(typeof lastSeenReleaseVersion === "string" && isReleaseVersion(lastSeenReleaseVersion)
        ? { lastSeenReleaseVersion }
        : {}),
    };
  } catch {
    return EMPTY_SETTINGS;
  }
}

/** Merge a patch while holding a writer lock shared by profiles using this DSH home. */
export function updateSettings(
  patch: Partial<PstackSettings>,
  path: string = settingsFilePath(),
): PstackSettings {
  return updateSettingsIf(() => patch, path)!;
}

export function updateSettingsIf(
  decide: (current: PstackSettings) => Partial<PstackSettings> | null,
  path: string = settingsFilePath(),
): PstackSettings | undefined {
  using _lock = lockConfigurationFile(path);
  const current = readSettings(path);
  const patch = decide(current);
  if (patch === null) return undefined;
  const next = { ...current, ...patch };
  writeFileAtomically(path, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}
