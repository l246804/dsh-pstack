import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  compareReleaseNotesAlignment,
  normalizeRepositoryBaseUrl,
  rewriteReleaseLinksForVersion,
  validateReleaseNotes,
  type ParsedReleaseNotes,
  type ReleaseNotesLanguage,
} from "../../src/release-notes/format.ts";
import { compareVersions, isReleaseVersion } from "../../src/release-notes/policy.ts";
import { RELEASE_NOTES_LANGUAGES } from "../../src/release-notes/format.ts";

export const RELEASE_NOTES_DIR = "docs/releases";

export function repositoryUrlFromPackage(root: string): string {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
    repository?: unknown;
  };
  return normalizeRepositoryBaseUrl(manifest.repository);
}

function releaseNotesDirectory(root: string): string {
  return join(root, RELEASE_NOTES_DIR);
}

export function releaseNotesFileName(version: string, language: ReleaseNotesLanguage): string {
  return `${version}${language === "zh" ? ".zh" : ""}.md`;
}

function releaseNotesFilePath(
  root: string,
  version: string,
  language: ReleaseNotesLanguage,
): string {
  return join(root, RELEASE_NOTES_DIR, releaseNotesFileName(version, language));
}

function parseReleaseNotesFileName(
  name: string,
): { readonly version: string; readonly language: ReleaseNotesLanguage } | null {
  if (!name.endsWith(".md")) return null;
  const stem = name.slice(0, -3);
  const language: ReleaseNotesLanguage = stem.endsWith(".zh") ? "zh" : "en";
  const version = language === "zh" ? stem.slice(0, -3) : stem;
  return { version, language };
}

/** Versions that have at least one valid `docs/releases/<version>[.zh].md` file. */
function listReleaseNoteVersions(root: string): string[] {
  let names: string[];
  try {
    names = readdirSync(releaseNotesDirectory(root), { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const versions = new Set<string>();
  for (const name of names) {
    const parsed = parseReleaseNotesFileName(name);
    if (parsed !== null && isReleaseVersion(parsed.version)) versions.add(parsed.version);
  }
  return [...versions].sort(compareVersions);
}

/** Versions in `docs/releases/` greater than the current package.json version. */
function scanReleaseDrafts(root: string, currentVersion: string): string[] {
  if (!isReleaseVersion(currentVersion)) {
    throw new Error(`invalid current version: ${currentVersion}`);
  }
  return listReleaseNoteVersions(root).filter(
    (version) => compareVersions(version, currentVersion) > 0,
  );
}

export function readPackageVersion(root: string): string {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
    version?: unknown;
  };
  if (typeof manifest.version !== "string" || !isReleaseVersion(manifest.version)) {
    throw new Error(`package.json has an invalid release version: ${String(manifest.version)}`);
  }
  return manifest.version;
}

interface ReleaseNotesPair {
  readonly en: ParsedReleaseNotes;
  readonly zh: ParsedReleaseNotes;
}

/** Validate one archived version: both files exist, pass per-language rules, and align. */
function validateReleaseNotesPair(root: string, version: string): ReleaseNotesPair {
  const parsed = {} as Record<ReleaseNotesLanguage, ParsedReleaseNotes>;
  for (const { id: language } of RELEASE_NOTES_LANGUAGES) {
    const name = releaseNotesFileName(version, language);
    const path = releaseNotesFilePath(root, version, language);
    if (!existsSync(path)) throw new Error(`${RELEASE_NOTES_DIR}/${name} is missing`);
    try {
      parsed[language] = validateReleaseNotes(readFileSync(path, "utf8"), language);
    } catch (error) {
      throw new Error(`${RELEASE_NOTES_DIR}/${name}: ${(error as Error).message}`);
    }
  }
  const problems = compareReleaseNotesAlignment(parsed.en, parsed.zh);
  if (problems.length > 0) {
    throw new Error(
      `${RELEASE_NOTES_DIR}/${version}.md and ${version}.zh.md are out of alignment: ${problems.join("; ")}`,
    );
  }
  return { en: parsed.en, zh: parsed.zh };
}

interface ReleaseNotesCheck {
  readonly ok: boolean;
  readonly versions: readonly string[];
  readonly files: readonly string[];
  readonly problems: readonly string[];
}

/** Read-only validation of every release-note file currently in docs/releases/. */
export function checkReleaseNotesArchive(root: string): ReleaseNotesCheck {
  const problems: string[] = [];
  let entries: string[];
  try {
    entries = readdirSync(releaseNotesDirectory(root), { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {
        ok: false,
        versions: [],
        files: [],
        problems: [`${RELEASE_NOTES_DIR}/ is missing`],
      };
    }
    throw error;
  }

  const byVersion = new Map<string, { en?: string; zh?: string }>();
  const files: string[] = [];

  for (const name of entries) {
    const parsed = parseReleaseNotesFileName(name);
    if (parsed === null) {
      problems.push(`${RELEASE_NOTES_DIR}/${name}: not a release notes markdown file`);
      continue;
    }
    if (!isReleaseVersion(parsed.version)) {
      problems.push(`${RELEASE_NOTES_DIR}/${name}: "${parsed.version}" is not a valid version`);
      continue;
    }
    const bucket = byVersion.get(parsed.version) ?? {};
    bucket[parsed.language] = name;
    byVersion.set(parsed.version, bucket);
    files.push(name);
  }

  const versions = [...byVersion.keys()].sort(compareVersions);
  for (const version of versions) {
    const bucket = byVersion.get(version)!;
    if (bucket.en === undefined) {
      problems.push(
        `${RELEASE_NOTES_DIR}/${bucket.zh}: missing the English primary document ${RELEASE_NOTES_DIR}/${version}.md`,
      );
      continue;
    }
    let en: ParsedReleaseNotes | undefined;
    let zh: ParsedReleaseNotes | undefined;
    try {
      en = validateReleaseNotes(
        readFileSync(join(releaseNotesDirectory(root), bucket.en), "utf8"),
        "en",
      );
    } catch (error) {
      problems.push(`${RELEASE_NOTES_DIR}/${bucket.en}: ${(error as Error).message}`);
    }
    if (bucket.zh !== undefined) {
      try {
        zh = validateReleaseNotes(
          readFileSync(join(releaseNotesDirectory(root), bucket.zh), "utf8"),
          "zh",
        );
      } catch (error) {
        problems.push(`${RELEASE_NOTES_DIR}/${bucket.zh}: ${(error as Error).message}`);
      }
    }
    if (en !== undefined && zh !== undefined) {
      for (const problem of compareReleaseNotesAlignment(en, zh)) {
        problems.push(`${RELEASE_NOTES_DIR}/${version}.md vs .zh.md: ${problem}`);
      }
    }
  }

  return { ok: problems.length === 0, versions, files, problems };
}

interface GitResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

function runGit(root: string, args: string[]): GitResult {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.error !== undefined) throw new Error(`failed to run git: ${result.error.message}`);
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

/** Require both language files to be tracked in git and unchanged since HEAD. */
export function assertReleaseNotesCommitted(root: string, version: string): void {
  for (const { id: language } of RELEASE_NOTES_LANGUAGES) {
    const path = `${RELEASE_NOTES_DIR}/${releaseNotesFileName(version, language)}`;
    if (runGit(root, ["ls-files", "--error-unmatch", "--", path]).status !== 0) {
      throw new Error(`${path} is not tracked. Commit it before releasing so the tag includes it.`);
    }
    if (runGit(root, ["diff", "--quiet", "HEAD", "--", path]).status !== 0) {
      throw new Error(`${path} has uncommitted or staged changes. Commit it before releasing.`);
    }
  }
}

/** The single unreleased draft: the only docs/releases version newer than package.json. */
export function pendingReleaseVersion(root: string): string {
  const currentVersion = readPackageVersion(root);
  const drafts = scanReleaseDrafts(root, currentVersion);
  if (drafts.length === 0) {
    throw new Error(
      `no release notes draft newer than ${currentVersion} in ${RELEASE_NOTES_DIR}/; author ${RELEASE_NOTES_DIR}/<version>.md and .zh.md first`,
    );
  }
  if (drafts.length > 1) {
    throw new Error(
      `expected exactly one release notes draft newer than ${currentVersion} in ${RELEASE_NOTES_DIR}/, found: ${drafts.join(", ")}`,
    );
  }
  const version = drafts[0]!;
  validateReleaseNotesPair(root, version);
  assertReleaseNotesCommitted(root, version);
  return version;
}

/** Validate everything bumpp's execute hook needs before a release commit is created. */
export function assertReleaseNotesForRelease(
  root: string,
  newVersion: string,
  currentVersion: string,
): void {
  if (!isReleaseVersion(newVersion)) {
    throw new Error(`invalid release version: ${newVersion}`);
  }
  validateReleaseNotesPair(root, newVersion);
  assertReleaseNotesCommitted(root, newVersion);
  const otherDrafts = scanReleaseDrafts(root, currentVersion).filter(
    (version) => version !== newVersion,
  );
  if (otherDrafts.length > 0) {
    throw new Error(
      `other release notes drafts newer than ${currentVersion} exist: ${otherDrafts.join(", ")}. Remove them before releasing ${newVersion}.`,
    );
  }
}

function renderGithubReleaseBody(
  english: string,
  chinese: string,
  version: string,
  repositoryUrl: string,
): string {
  const link = `${repositoryUrl}/blob/v${version}/${RELEASE_NOTES_DIR}/${version}.zh.md`;
  return [
    `**English** · [简体中文](${link})`,
    "",
    english.trim(),
    "",
    "<details>",
    "<summary>简体中文</summary>",
    "",
    chinese.trim(),
    "",
    "</details>",
    "",
  ].join("\n");
}

export function buildGithubReleaseBody(root: string, version: string): string {
  if (!isReleaseVersion(version)) throw new Error(`invalid release version: ${version}`);
  const read = (language: ReleaseNotesLanguage): string => {
    const name = releaseNotesFileName(version, language);
    const path = releaseNotesFilePath(root, version, language);
    if (!existsSync(path)) throw new Error(`${RELEASE_NOTES_DIR}/${name} is missing`);
    const text = readFileSync(path, "utf8");
    if (text.trim() === "") throw new Error(`${RELEASE_NOTES_DIR}/${name} is empty`);
    return text.trim();
  };
  return renderGithubReleaseBody(
    rewriteReleaseLinksForVersion(read("en"), version, repositoryUrlFromPackage(root)),
    rewriteReleaseLinksForVersion(read("zh"), version, repositoryUrlFromPackage(root)),
    version,
    repositoryUrlFromPackage(root),
  );
}
