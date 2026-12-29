/** Wire shapes for the release-notes Remote contract, shared by Host and Client. */

import { parseRecord, WireTypeError } from "../lib/wire-error.ts";
import { isReleaseVersion } from "./policy.ts";

export interface ReleaseVersionSummary {
  readonly version: string;
  readonly hasEn: boolean;
  readonly hasZh: boolean;
  /** Whether this release notes archive has an Upgrade and migration section. */
  readonly hasUpgrade: boolean;
}

export type ReleasePrompt =
  | { readonly kind: "none" }
  | { readonly kind: "baseline"; readonly version: string }
  | {
      readonly kind: "show";
      readonly activeVersion: string;
      readonly fromVersion: string | null;
      readonly versions: readonly string[];
    };

export interface ReleaseStatus {
  readonly activeVersion: string;
  /** Repository base URL from package.json `repository`, e.g. https://github.com/owner/repo. */
  readonly repositoryUrl: string;
  readonly prompt: ReleasePrompt;
  /** Available versions (released or current), newest first. */
  readonly availableVersions: readonly ReleaseVersionSummary[];
}

export interface ReleaseNoteDocument {
  readonly version: string;
  readonly en: string | null;
  readonly zh: string | null;
}

function parseVersion(value: unknown, path: string): string {
  if (typeof value !== "string" || !isReleaseVersion(value)) {
    throw new WireTypeError(path, "a semantic version string");
  }
  return value;
}

function parseStringArray(value: unknown, path: string): readonly string[] {
  if (!Array.isArray(value)) throw new WireTypeError(path, "an array");
  return value.map((item, index) => parseVersion(item, `${path}[${index}]`));
}

function parsePrompt(value: unknown): ReleasePrompt {
  const record = parseRecord(value, "prompt");
  if (record["kind"] === "none") return { kind: "none" };
  if (record["kind"] === "baseline") {
    return { kind: "baseline", version: parseVersion(record["version"], "prompt.version") };
  }
  if (record["kind"] === "show") {
    const fromVersion = record["fromVersion"];
    if (
      fromVersion !== null &&
      (typeof fromVersion !== "string" || !isReleaseVersion(fromVersion))
    ) {
      throw new WireTypeError("prompt.fromVersion", "null or a semantic version string");
    }
    return {
      kind: "show",
      activeVersion: parseVersion(record["activeVersion"], "prompt.activeVersion"),
      fromVersion: fromVersion as string | null,
      versions: parseStringArray(record["versions"], "prompt.versions"),
    };
  }
  throw new WireTypeError("prompt.kind", '"none", "baseline", or "show"');
}

export function parseReleaseStatus(value: unknown): ReleaseStatus {
  const record = parseRecord(value, "status");
  if (!Array.isArray(record["availableVersions"])) {
    throw new WireTypeError("status.availableVersions", "an array");
  }
  return {
    activeVersion: parseVersion(record["activeVersion"], "status.activeVersion"),
    repositoryUrl: (() => {
      const value = record["repositoryUrl"];
      if (typeof value !== "string" || !/^https?:\/\/\S+$/.test(value)) {
        throw new WireTypeError("status.repositoryUrl", "an http(s) repository URL");
      }
      return value;
    })(),
    prompt: parsePrompt(record["prompt"]),
    availableVersions: record["availableVersions"].map((item, index) => {
      const entry = parseRecord(item, `status.availableVersions[${index}]`);
      if (
        typeof entry["hasEn"] !== "boolean" ||
        typeof entry["hasZh"] !== "boolean" ||
        typeof entry["hasUpgrade"] !== "boolean"
      ) {
        throw new WireTypeError(
          `status.availableVersions[${index}]`,
          "boolean language and upgrade flags",
        );
      }
      return {
        version: parseVersion(entry["version"], `status.availableVersions[${index}].version`),
        hasEn: entry["hasEn"],
        hasZh: entry["hasZh"],
        hasUpgrade: entry["hasUpgrade"],
      };
    }),
  };
}

export function parseReadNotesRequest(value: unknown): { readonly versions: readonly string[] } {
  const record = parseRecord(value, "request");
  const versions = parseStringArray(record["versions"], "request.versions");
  if (versions.length === 0 || versions.length > 50) {
    throw new WireTypeError("request.versions", "between 1 and 50 versions");
  }
  return { versions };
}

export function parseReleaseNoteDocuments(value: unknown): readonly ReleaseNoteDocument[] {
  if (!Array.isArray(value)) throw new WireTypeError("documents", "an array");
  return value.map((item, index) => {
    const entry = parseRecord(item, `documents[${index}]`);
    const en = entry["en"];
    const zh = entry["zh"];
    if ((en !== null && typeof en !== "string") || (zh !== null && typeof zh !== "string")) {
      throw new WireTypeError(`documents[${index}]`, "nullable string documents");
    }
    return {
      version: parseVersion(entry["version"], `documents[${index}].version`),
      en: en as string | null,
      zh: zh as string | null,
    };
  });
}

export function parseAcknowledgeRequest(value: unknown): { readonly version: string } {
  const record = parseRecord(value, "request");
  return { version: parseVersion(record["version"], "request.version") };
}

export function parseAcknowledgeResult(value: unknown): {
  readonly recorded: boolean;
  readonly lastSeenVersion: string | null;
} {
  const record = parseRecord(value, "result");
  const lastSeenVersion = record["lastSeenVersion"];
  if (
    typeof record["recorded"] !== "boolean" ||
    (lastSeenVersion !== null &&
      (typeof lastSeenVersion !== "string" || !isReleaseVersion(lastSeenVersion)))
  ) {
    throw new WireTypeError("result", "recorded boolean and nullable lastSeenVersion");
  }
  return { recorded: record["recorded"], lastSeenVersion: lastSeenVersion as string | null };
}
