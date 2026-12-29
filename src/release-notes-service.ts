/**
 * Host release-notes service: the cached active version, archived release documents,
 * and the persisted last-seen version behind the upgrade dialog.
 */

import { existsSync, readFileSync, readdirSync, type Dirent } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { Context } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-session-persistence";
import { TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import type {} from "@deepseek-ai/dsh-typert-registry";

import { describeError } from "./lib/errors.ts";
import { pstackHomePaths } from "./pstack/home.ts";
import { readSettings, settingsFilePath, updateSettings } from "./pstack/settings.ts";
import { hasUpgradeSection, rewriteReleaseLinksForVersion } from "./release-notes/format.ts";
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
export interface AcknowledgeReleaseResult {
  readonly recorded: boolean;
  readonly lastSeenVersion: string | null;
}

export interface ReleaseNotesCatalogOptions {
  /** Package root holding `package.json` and `docs/releases/`. Defaults to this package. */
  readonly rootDir?: string;
  /** Settings file to read and write. Defaults to the pstack settings path. */
  readonly settingsPath?: string;
  /** Whether DSH has prior session usage. Defaults to false. */
  readonly hasPriorUsage?: () => Promise<boolean>;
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
  private readonly hasPriorUsage: () => Promise<boolean>;

  constructor(options: ReleaseNotesCatalogOptions | string = {}) {
    const resolved = typeof options === "string" ? { rootDir: options } : options;
    this.rootDir = resolved.rootDir ?? PACKAGE_ROOT;
    this.settingsPath = resolved.settingsPath ?? settingsFilePath();
    this.hasPriorUsage = resolved.hasPriorUsage ?? (async () => false);
    // Cache the running version for the life of the Host: pnpm may replace the
    // package on disk while this old process is still running.
    this.activeVersion = readActiveVersion(this.rootDir);
  }

  /** Whether the upgrade dialog should show, plus the archived notes index. */
  async getReleaseStatus(): Promise<ReleaseStatus> {
    const availableVersions = this.listAvailableVersions();
    const lastSeenVersion = readSettings(this.settingsPath).lastSeenReleaseVersion ?? null;
    const decision = decideReleasePrompt({
      activeVersion: this.activeVersion,
      lastSeenVersion,
      hasPriorUsage: await this.hasPriorUsageSafely(),
      availableVersions: availableVersions.map((entry) => entry.version),
    });
    if (decision.kind === "baseline") {
      // A fresh install silently records the baseline; no dialog and no client write-back.
      this.recordLastSeen(decision.version);
      return { activeVersion: this.activeVersion, prompt: { kind: "none" }, availableVersions };
    }
    return { activeVersion: this.activeVersion, prompt: decision, availableVersions };
  }

  /** Bilingual release documents in the requested order; a missing language is null. */
  readReleaseNotes(request: {
    readonly versions: readonly string[];
  }): readonly ReleaseNoteDocument[] {
    return request.versions.map((version) => this.readDocument(version));
  }

  /** Persist one acknowledgement, refusing a stale version so it cannot overwrite newer state. */
  acknowledgeRelease(request: { readonly version: string }): AcknowledgeReleaseResult {
    const lastSeenVersion = readSettings(this.settingsPath).lastSeenReleaseVersion ?? null;
    if (!shouldRecordAcknowledgement(request.version, this.activeVersion, lastSeenVersion)) {
      return { recorded: false, lastSeenVersion };
    }
    updateSettings({ lastSeenReleaseVersion: request.version }, this.settingsPath);
    return { recorded: true, lastSeenVersion: request.version };
  }

  private async hasPriorUsageSafely(): Promise<boolean> {
    try {
      return await this.hasPriorUsage();
    } catch (error) {
      console.warn(`[pstack] could not check for prior sessions: ${describeError(error)}`);
      return false;
    }
  }

  private recordLastSeen(version: string): void {
    try {
      updateSettings({ lastSeenReleaseVersion: version }, this.settingsPath);
    } catch (error) {
      console.warn(`[pstack] could not record the release-notes baseline: ${describeError(error)}`);
    }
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
      en: readReleaseFile(join(directory, `${version}.md`), version),
      zh: readReleaseFile(join(directory, `${version}.zh.md`), version),
    };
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

function readActiveVersion(rootDir: string): string {
  const text = readFileSync(join(rootDir, "package.json"), "utf8");
  const parsed = JSON.parse(text) as { version?: unknown };
  if (typeof parsed.version !== "string" || !isReleaseVersion(parsed.version)) {
    throw new Error(`dsh-pstack package.json has no valid version: ${String(parsed.version)}`);
  }
  return parsed.version;
}

function readPlainFile(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function readReleaseFile(path: string, version: string): string | null {
  try {
    return rewriteReleaseLinksForVersion(readFileSync(path, "utf8"), version);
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
  static inject = ["typert", "sessionPersistence", "pstackHome"];

  private readonly catalog: ReleaseNotesCatalog;

  constructor(ctx: Context, options: PstackReleaseNotesServiceOptions = {}) {
    super(ctx, RELEASE_NOTES_SERVICE);
    this.catalog = new ReleaseNotesCatalog({
      rootDir: options.rootDir,
      settingsPath: options.settingsPath,
      hasPriorUsage: async () => {
        // DSH auto-creates an empty session on first launch (a few config events
        // only); a session the user actually worked in has many more events.
        const sessions = await this.ctx.sessionPersistence.list();
        if (sessions.some((session) => (session.eventCount ?? 0) > 8)) return true;
        return existsSync(pstackHomePaths().models);
      },
    });
  }

  /** The running package version captured once when this service was constructed. */
  get activeVersion(): string {
    return this.catalog.activeVersion;
  }

  /** Whether the upgrade dialog should show, plus the archived notes index. */
  getReleaseStatus(): Promise<ReleaseStatus> {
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
