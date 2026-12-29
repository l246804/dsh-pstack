/**
 * Host release-notes service: the cached active version, archived release documents,
 * and the persisted last-seen version behind the upgrade dialog.
 */

import { existsSync, readFileSync, readdirSync, type Dirent } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { Context } from "@deepseek-ai/cordis";
import { TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import type {} from "@deepseek-ai/dsh-typert-registry";

import { describeError } from "./lib/errors.ts";
import { MODELS_FILENAME } from "./pstack/home.ts";
import { readSettings, settingsFilePath, updateSettingsIf } from "./pstack/settings.ts";
import {
  hasUpgradeSection,
  normalizeRepositoryBaseUrl,
  rewriteReleaseLinksForVersion,
} from "./release-notes/format.ts";
import {
  compareVersions,
  decideReleasePrompt,
  isReleaseVersion,
  shouldRecordAcknowledgement,
  sortVersionsDesc,
} from "./release-notes/policy.ts";
import { RELEASE_NOTES_SERVICE } from "./release-notes/remote.ts";
import type {
  ReleaseNoteDocument,
  ReleaseStatus,
  ReleaseVersionSummary,
} from "./release-notes/wire.ts";

/** Package root in both the built `dist/` layout and the `src/` source layout. */
const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Most recent acknowledgement result returned by {@link ReleaseNotesCatalog.acknowledgeRelease}. */
interface AcknowledgeReleaseResult {
  readonly recorded: boolean;
  readonly lastSeenVersion: string | null;
}

interface ReleaseNotesCatalogOptions {
  /** Package root holding `package.json` and `docs/releases/`. Defaults to this package. */
  readonly rootDir?: string;
  /** Settings file to read and write. Defaults to the pstack settings path. */
  readonly settingsPath?: string;
}

/**
 * Release-notes archive and prompt policy, separated from the Cordis Service shell
 * so tests can point it at a throwaway package root and settings file.
 */
export class ReleaseNotesCatalog {
  /** The running package version, read once at construction and never re-read. */
  readonly activeVersion: string;

  private readonly rootDir: string;
  private readonly settingsPath: string;
  private readonly repositoryUrl: string;

  constructor(options: ReleaseNotesCatalogOptions | string = {}) {
    const resolved = typeof options === "string" ? { rootDir: options } : options;
    this.rootDir = resolved.rootDir ?? PACKAGE_ROOT;
    this.settingsPath = resolved.settingsPath ?? settingsFilePath();
    // Cache the running version for the life of the Host: pnpm may replace the
    // package on disk while this old process is still running.
    const manifest = readPackageManifest(this.rootDir);
    if (typeof manifest.version !== "string" || !isReleaseVersion(manifest.version)) {
      throw new Error(`dsh-pstack package.json has no valid version: ${String(manifest.version)}`);
    }
    this.activeVersion = manifest.version;
    this.repositoryUrl = normalizeRepositoryBaseUrl(manifest.repository);
  }

  /** Whether the upgrade dialog should show, plus the archived notes index. */
  getReleaseStatus(): ReleaseStatus {
    const availableVersions = this.listAvailableVersions();
    const lastSeenVersion = readSettings(this.settingsPath).lastSeenReleaseVersion ?? null;
    const decision = decideReleasePrompt({
      activeVersion: this.activeVersion,
      lastSeenVersion,
      hasPriorUsage: !this.isFreshInstall(),
      availableVersions: availableVersions.map((entry) => entry.version),
    });
    if (decision.kind === "baseline") {
      // A fresh install silently records the baseline; no dialog and no client write-back.
      this.recordLastSeen(decision.version);
      return this.status({ kind: "none" }, availableVersions);
    }
    return this.status(decision, availableVersions);
  }

  /** Bilingual release documents in the requested order; a missing language is null. */
  readReleaseNotes(request: {
    readonly versions: readonly string[];
  }): readonly ReleaseNoteDocument[] {
    return request.versions.map((version) => this.readDocument(version));
  }

  /** Persist one acknowledgement, refusing a stale version so it cannot overwrite newer state. */
  acknowledgeRelease(request: { readonly version: string }): AcknowledgeReleaseResult {
    const next = updateSettingsIf((current) => {
      const lastSeen = current.lastSeenReleaseVersion ?? null;
      return shouldRecordAcknowledgement(request.version, this.activeVersion, lastSeen)
        ? { lastSeenReleaseVersion: request.version }
        : null;
    }, this.settingsPath);
    const lastSeenVersion =
      next?.lastSeenReleaseVersion ??
      readSettings(this.settingsPath).lastSeenReleaseVersion ??
      null;
    return { recorded: next !== undefined, lastSeenVersion };
  }

  private isFreshInstall(): boolean {
    const modelsPath = join(dirname(this.settingsPath), MODELS_FILENAME);
    return !existsSync(this.settingsPath) && !existsSync(modelsPath);
  }

  private recordLastSeen(version: string): void {
    try {
      updateSettingsIf((current) => {
        const seen = current.lastSeenReleaseVersion;
        return seen === undefined || compareVersions(version, seen) > 0
          ? { lastSeenReleaseVersion: version }
          : null;
      }, this.settingsPath);
    } catch (error) {
      console.warn(`[pstack] could not record the release-notes baseline: ${describeError(error)}`);
    }
  }

  private status(
    prompt: ReleaseStatus["prompt"],
    availableVersions: readonly ReleaseVersionSummary[],
  ): ReleaseStatus {
    return {
      activeVersion: this.activeVersion,
      repositoryUrl: this.repositoryUrl,
      prompt,
      availableVersions,
    };
  }

  private releasesDirectory(): string {
    return join(this.rootDir, "docs", "releases");
  }

  private listAvailableVersions(): ReleaseVersionSummary[] {
    let entries: Dirent[];
    try {
      entries = readdirSync(this.releasesDirectory(), { withFileTypes: true });
    } catch {
      return [];
    }
    const flags = new Map<string, { hasEn: boolean; hasZh: boolean }>();
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const parsed = parseReleaseFileName(entry.name);
      if (parsed === undefined) continue;
      const current = flags.get(parsed.version) ?? { hasEn: false, hasZh: false };
      flags.set(parsed.version, {
        hasEn: current.hasEn || parsed.language === "en",
        hasZh: current.hasZh || parsed.language === "zh",
      });
    }
    const directory = this.releasesDirectory();
    return sortVersionsDesc(
      [...flags.keys()].filter((version) => compareVersions(version, this.activeVersion) <= 0),
    ).map((version) => {
      const en = readPlainFile(join(directory, `${version}.md`));
      const zh = readPlainFile(join(directory, `${version}.zh.md`));
      return {
        version,
        hasEn: flags.get(version)!.hasEn,
        hasZh: flags.get(version)!.hasZh,
        hasUpgrade: hasUpgradeSection(en, "en") || hasUpgradeSection(zh, "zh"),
      };
    });
  }

  private readDocument(version: string): ReleaseNoteDocument {
    if (!isReleaseVersion(version)) throw new Error(`invalid release version: ${version}`);
    const directory = this.releasesDirectory();
    return {
      version,
      en: this.readReleaseFile(join(directory, `${version}.md`), version),
      zh: this.readReleaseFile(join(directory, `${version}.zh.md`), version),
    };
  }

  private readReleaseFile(path: string, version: string): string | null {
    try {
      return rewriteReleaseLinksForVersion(readFileSync(path, "utf8"), version, this.repositoryUrl);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }
}

function parseReleaseFileName(
  name: string,
): { readonly version: string; readonly language: "en" | "zh" } | undefined {
  if (name.endsWith(".zh.md")) {
    const version = name.slice(0, -".zh.md".length);
    return isReleaseVersion(version) ? { version, language: "zh" } : undefined;
  }
  if (name.endsWith(".md")) {
    const version = name.slice(0, -".md".length);
    return isReleaseVersion(version) ? { version, language: "en" } : undefined;
  }
  return undefined;
}

function readPackageManifest(rootDir: string): {
  version?: unknown;
  repository?: unknown;
} {
  return JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8")) as {
    version?: unknown;
    repository?: unknown;
  };
}

function readPlainFile(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export const name = "pstack-release-notes";

interface PstackReleaseNotesServiceOptions {
  readonly rootDir?: string;
  readonly settingsPath?: string;
}

declare module "@deepseek-ai/cordis" {
  interface Context {
    pstackReleaseNotes: PstackReleaseNotesService;
  }
}

/** Host Remote service for release-notes status, documents, and acknowledgement. */
export class PstackReleaseNotesService extends TypertRemoteService {
  static inject = ["typert", "pstackHome"];

  private readonly catalog: ReleaseNotesCatalog;

  constructor(ctx: Context, options: PstackReleaseNotesServiceOptions = {}) {
    super(ctx, RELEASE_NOTES_SERVICE);
    this.catalog = new ReleaseNotesCatalog(options);
  }

  /** The running package version captured once when this service was constructed. */
  get activeVersion(): string {
    return this.catalog.activeVersion;
  }

  /** Whether the upgrade dialog should show, plus the archived notes index. */
  getReleaseStatus(): ReleaseStatus {
    return this.catalog.getReleaseStatus();
  }

  /** Bilingual release documents in the requested order; a missing language is null. */
  readReleaseNotes(request: {
    readonly versions: readonly string[];
  }): readonly ReleaseNoteDocument[] {
    return this.catalog.readReleaseNotes(request);
  }

  /** Persist one acknowledgement, refusing a stale version so it cannot overwrite newer state. */
  acknowledgeRelease(request: { readonly version: string }): AcknowledgeReleaseResult {
    return this.catalog.acknowledgeRelease(request);
  }
}

export default PstackReleaseNotesService;
