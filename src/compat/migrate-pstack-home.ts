/** Startup migration from the legacy `$DSH_HOME` root layout. */

import { constants, copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

import { lockConfigurationFile } from "../pstack/config-lock.ts";

import { migrateMdcToJson } from "./mdc-to-json.ts";
import { upgradeRoleFile } from "./upgrade-role-file.ts";
import { resolveDshHome } from "../lib/dsh-home.ts";
import { describeError } from "../lib/errors.ts";
import { pstackHomePaths, type PstackHomePaths } from "../pstack/home.ts";

/** Legacy filenames at the `$DSH_HOME` root. `pstack-repair.json` is never migrated. */
const LEGACY_MODELS_FILENAME = "pstack-models.json";
const LEGACY_MODELS_MDC_FILENAME = "pstack-models.mdc";
const LEGACY_SETTINGS_FILENAME = "pstack-settings.json";

function moveLegacyIfDestinationMissing(legacyPath: string, currentPath: string): void {
  if (existsSync(currentPath) || !existsSync(legacyPath)) return;
  mkdirSync(dirname(currentPath), { recursive: true });
  try {
    copyFileSync(legacyPath, currentPath, constants.COPYFILE_EXCL);
    rmSync(legacyPath, { force: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    // A concurrent startup pass may have won the race: the source is gone
    // (ENOENT) or the destination already exists (EEXIST).
    if (code === "ENOENT" || (code === "EEXIST" && existsSync(currentPath))) return;
    throw error;
  }
}

/** Report the target and failure for a skipped startup migration, including lock failures. */
function warnMigration(source: string, error: unknown): void {
  console.warn(`[pstack] startup migration for ${source} was skipped: ${describeError(error)}`);
}

/** Converge `$DSH_HOME` on the current pstack layout in one best-effort startup pass. */
export function migratePstackHome(dshHome: string = resolveDshHome()): void {
  const paths = pstackHomePaths(dshHome);

  try {
    if (
      [
        paths.models,
        join(dshHome, LEGACY_MODELS_FILENAME),
        join(dshHome, LEGACY_MODELS_MDC_FILENAME),
      ].some((path) => existsSync(path))
    ) {
      using _lock = lockConfigurationFile(paths.models);
      migrateModels(dshHome, paths);
    }
  } catch (error) {
    warnMigration(paths.models, error);
  }

  try {
    const legacySettings = join(dshHome, LEGACY_SETTINGS_FILENAME);
    if (existsSync(legacySettings)) {
      using _lock = lockConfigurationFile(paths.settings);
      moveLegacyIfDestinationMissing(legacySettings, paths.settings);
    }
  } catch (error) {
    warnMigration(paths.settings, error);
  }
}

function migrateModels(dshHome: string, paths: PstackHomePaths): void {
  const legacyModels = join(dshHome, LEGACY_MODELS_FILENAME);
  const legacyMdc = join(dshHome, LEGACY_MODELS_MDC_FILENAME);

  if (!existsSync(paths.models)) {
    if (existsSync(legacyModels)) {
      const result = upgradeRoleFile(legacyModels);
      if (result.status === "unreadable") {
        warnMigration(legacyModels, result.reason);
        return;
      }
      moveLegacyIfDestinationMissing(legacyModels, paths.models);
    } else if (existsSync(legacyMdc)) {
      migrateMdcToJson(legacyMdc, paths.models);
    }
  }

  if (existsSync(paths.models)) {
    const result = upgradeRoleFile(paths.models);
    if (result.status === "unreadable") warnMigration(paths.models, result.reason);
  }
}
