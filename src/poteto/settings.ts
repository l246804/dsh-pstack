/** Global session defaults persisted in `$DSH_HOME/pstack/settings.json`. */

import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { writeFileAtomically } from "../lib/atomic-write.ts";
import { pstackHomePaths } from "../pstack/home.ts";
import {
  DEFAULT_POTETO_CHECKPOINT_SETTINGS,
  normalizePotetoCheckpointSettings,
  type PotetoCheckpointSettings,
} from "./checkpoint-settings.ts";

/** The whole settings document. */
export interface PstackSettings {
  readonly potetoDefault: boolean;
  readonly potetoCheckpoint: PotetoCheckpointSettings;
  readonly restrictSubagentModels: boolean;
}

/** Defaults used when the file is missing or corrupt. */
export const EMPTY_SETTINGS: PstackSettings = {
  potetoDefault: false,
  potetoCheckpoint: DEFAULT_POTETO_CHECKPOINT_SETTINGS,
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
    return {
      potetoDefault: parsed["potetoDefault"] === true,
      potetoCheckpoint: normalizePotetoCheckpointSettings(parsed["potetoCheckpoint"]),
      restrictSubagentModels: parsed["restrictSubagentModels"] === true,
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
  mkdirSync(dirname(path), { recursive: true });
  // SQLite releases the lock on close or process exit. The JSON remains the settings store.
  using lock = new DatabaseSync(`${path}.lock`, { timeout: 2000 });
  lock.exec("BEGIN IMMEDIATE");
  const next = { ...readSettings(path), ...patch };
  writeFileAtomically(path, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}
