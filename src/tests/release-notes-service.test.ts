import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it } from "vite-plus/test";

import { ReleaseNotesCatalog } from "../release-notes-service.ts";
import { readSettings, updateSettings } from "../pstack/settings.ts";

const cleanups: string[] = [];
afterEach(() => {
  for (const dir of cleanups.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function setup(options: {
  version: string;
  files?: Record<string, string>;
  homeFiles?: Record<string, string>;
}): { rootDir: string; settingsPath: string; catalog: ReleaseNotesCatalog } {
  const rootDir = mkdtempSync(join(tmpdir(), "pstack-release-notes-"));
  cleanups.push(rootDir);
  mkdirSync(join(rootDir, "docs", "releases"), { recursive: true });
  writeFileSync(
    join(rootDir, "package.json"),
    JSON.stringify({
      name: "dsh-pstack",
      version: options.version,
      repository: { type: "git", url: "git+https://github.com/example-owner/dsh-pstack.git" },
    }),
  );
  for (const [name, text] of Object.entries(options.files ?? {})) {
    writeFileSync(join(rootDir, "docs", "releases", name), text);
  }
  const settingsPath = join(rootDir, "home", "pstack", "settings.json");
  for (const [name, text] of Object.entries(options.homeFiles ?? {})) {
    const target = join(dirname(settingsPath), name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  const catalog = new ReleaseNotesCatalog({ rootDir, settingsPath });
  return { rootDir, settingsPath, catalog };
}

const EN = `New release notes view.

### ✨ Added

- **ui**: Show release notes after upgrading. See [ADR](../adr/0013-share-pstack-home-across-profiles.md#决定).
`;

const ZH = `新增升级后的发布说明视图。

### ✨ 新增

- **ui**：升级后显示发布说明。参考 [ADR](../adr/0013-share-pstack-home-across-profiles.md#决定)。
`;

describe("release notes catalog", () => {
  it("caches activeVersion at startup so on-disk upgrades do not trigger notes before restart", async () => {
    const { rootDir, settingsPath, catalog } = setup({
      version: "0.7.0",
      homeFiles: { "settings.json": "{}" },
      files: { "0.7.0.md": EN, "0.8.0.md": EN },
    });
    updateSettings({ lastSeenReleaseVersion: "0.7.0" }, settingsPath);
    writeFileSync(
      join(rootDir, "package.json"),
      JSON.stringify({ name: "dsh-pstack", version: "0.8.0" }),
    );
    const status = catalog.getReleaseStatus();
    expect(status.activeVersion).toBe("0.7.0");
    expect(status.prompt).toEqual({ kind: "none" });
    // Unreleased draft 0.8.0 on disk is not exposed in the browser version list.
    expect(status.availableVersions.map((item) => item.version)).toEqual(["0.7.0"]);
  });

  it("silently baselines only when neither settings.json nor models.json exists", () => {
    const { settingsPath, catalog } = setup({
      version: "0.8.0",
      files: { "0.8.0.md": EN },
    });
    const first = catalog.getReleaseStatus();
    expect(first.prompt).toEqual({ kind: "none" });
    expect(readSettings(settingsPath).lastSeenReleaseVersion).toBe("0.8.0");
    expect(catalog.getReleaseStatus().prompt.kind).toBe("none");
  });

  it("treats an existing user with models.json but no settings.json as an upgrade, not a fresh install", () => {
    const { settingsPath, catalog } = setup({
      version: "0.8.0",
      homeFiles: { "models.json": '{"version":2,"roles":{}}' },
      files: { "0.7.0.md": EN, "0.8.0.md": EN, "0.8.0.zh.md": ZH },
    });
    const status = catalog.getReleaseStatus();
    expect(status.prompt).toEqual({
      kind: "show",
      activeVersion: "0.8.0",
      fromVersion: null,
      versions: ["0.8.0"],
    });
    expect(readSettings(settingsPath).lastSeenReleaseVersion).toBeUndefined();
  });

  it("treats an existing user with settings.json (and no lastSeen) as an upgrade", () => {
    const { catalog } = setup({
      version: "0.8.0",
      homeFiles: { "settings.json": '{"potetoDefault":true}' },
      files: { "0.7.0.md": EN, "0.8.0.md": EN },
    });
    expect(catalog.getReleaseStatus().prompt).toEqual({
      kind: "show",
      activeVersion: "0.8.0",
      fromVersion: null,
      versions: ["0.8.0"],
    });
  });

  it("merges every archived version in (lastSeen, active] on upgrade and deduplicates acknowledgement", () => {
    const { settingsPath, catalog } = setup({
      version: "0.8.0",
      files: {
        "0.7.0.md": EN,
        "0.7.1.md": EN,
        "0.7.1.zh.md": ZH,
        "0.8.0.md": EN,
        "0.8.0.zh.md": ZH,
      },
    });
    updateSettings({ lastSeenReleaseVersion: "0.7.0" }, settingsPath);
    const status = catalog.getReleaseStatus();
    expect(status.repositoryUrl).toBe("https://github.com/example-owner/dsh-pstack");
    expect(status.prompt).toEqual({
      kind: "show",
      activeVersion: "0.8.0",
      fromVersion: "0.7.0",
      versions: ["0.8.0", "0.7.1"],
    });
    const summaries = status.availableVersions;
    expect(summaries.find((s) => s.version === "0.7.1")).toEqual({
      version: "0.7.1",
      hasEn: true,
      hasZh: true,
      hasUpgrade: false,
    });
    expect(summaries.find((s) => s.version === "0.7.0")).toEqual({
      version: "0.7.0",
      hasEn: true,
      hasZh: false,
      hasUpgrade: false,
    });

    updateSettings({ lastSeenReleaseVersion: "0.8.1" }, settingsPath);
    expect(catalog.acknowledgeRelease({ version: "0.8.0" })).toEqual({
      recorded: false,
      lastSeenVersion: "0.8.1",
    });
    updateSettings({ lastSeenReleaseVersion: "0.7.0" }, settingsPath);
    expect(catalog.acknowledgeRelease({ version: "0.7.1" }).recorded).toBe(false);
    expect(catalog.acknowledgeRelease({ version: "0.8.0" })).toEqual({
      recorded: true,
      lastSeenVersion: "0.8.0",
    });
    expect(catalog.getReleaseStatus().prompt).toEqual({ kind: "none" });

    // Other settings updates preserve lastSeenReleaseVersion.
    updateSettings({ potetoDefault: true }, settingsPath);
    expect(readSettings(settingsPath).lastSeenReleaseVersion).toBe("0.8.0");
  });

  it("reads bilingual documents, rewrites relative links to the tag, and rejects bad versions", () => {
    const { catalog } = setup({
      version: "0.8.0",
      files: { "0.8.0.md": EN, "0.8.0.zh.md": ZH },
    });
    const docs = catalog.readReleaseNotes({ versions: ["0.8.0", "0.7.9"] });
    expect(docs[0]!.en).toContain(
      "https://github.com/example-owner/dsh-pstack/blob/v0.8.0/docs/adr/0013-share-pstack-home-across-profiles.md#决定",
    );
    expect(docs[0]!.zh).toContain("升级后显示发布说明");
    expect(docs[1]).toEqual({ version: "0.7.9", en: null, zh: null });
    expect(() => catalog.readReleaseNotes({ versions: ["../../etc/passwd"] })).toThrow(
      "invalid release version",
    );
  });
});
