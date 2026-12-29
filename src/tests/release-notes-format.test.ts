import { describe, expect, it } from "vite-plus/test";

import {
  compareReleaseNotesAlignment,
  hasUpgradeSection,
  normalizeRepositoryBaseUrl,
  rewriteReleaseLinksForVersion,
  validateReleaseNotes,
} from "../release-notes/format.ts";
import {
  compareVersions,
  decideReleasePrompt,
  shouldRecordAcknowledgement,
} from "../release-notes/policy.ts";
import { parseReleaseStatus } from "../release-notes/wire.ts";

const EN = `Adds release notes.

### ✨ Added

- **ui**: Show release notes after upgrading. Users can close the dialog once.

### 🛠️ Internal

- **playground**: Add a UI scenario for the dialog.
`;

const ZH = `新增升级后的发布说明。

### ✨ 新增

- **ui**：升级后弹出发布说明。用户关闭后不再自动弹出。

### 🛠️ 内部

- **playground**：新增弹窗 UI 验证场景。
`;

describe("release notes format", () => {
  it("parses and validates aligned bilingual notes", () => {
    const en = validateReleaseNotes(EN, "en");
    const zh = validateReleaseNotes(ZH, "zh");
    expect(en.lead).toBe("Adds release notes.");
    expect(en.sections.map((section) => section.id)).toEqual(["added", "internal"]);
    expect(compareReleaseNotesAlignment(en, zh)).toEqual([]);
  });

  it("rejects playground in Fixed and user scopes in Internal", () => {
    const bad = `导语。\n\n### 🐛 修复\n\n- **playground**：修复场景。\n`;
    expect(() => validateReleaseNotes(bad, "zh")).toThrow('scope "playground" is not allowed');

    const badUser = `Lead.\n\n### 🛠️ Internal\n\n- **roles**: Internal tweak.\n`;
    expect(() => validateReleaseNotes(badUser, "en")).toThrow('scope "roles" is not allowed');
  });

  it("rejects h1/h2 headings, empty sections, placeholders, and misaligned scope order", () => {
    expect(() =>
      validateReleaseNotes(`# Title\n\nLead.\n\n### ✨ Added\n\n- **ui**: x.\n`, "en"),
    ).toThrow("forbidden h1/h2");
    expect(() =>
      validateReleaseNotes(`Lead.\n\n### ✨ Added\n\n### 🐛 Fixed\n\n- **ui**: x.\n`, "en"),
    ).toThrow("is empty");
    expect(() =>
      validateReleaseNotes(`导语 待确认.\n\n### ✨ 新增\n\n- **ui**：x。\n`, "zh"),
    ).toThrow("placeholder");

    const en = validateReleaseNotes(EN, "en");
    const zh = validateReleaseNotes(
      ZH.replace(
        "- **ui**：升级后弹出发布说明。用户关闭后不再自动弹出。",
        "- **roles**：角色调整。",
      ),
      "zh",
    );
    expect(
      compareReleaseNotesAlignment(en, zh).some((item) => item.includes("scope differs")),
    ).toBe(true);
  });

  it("detects whether archived notes contain an Upgrade and migration section", () => {
    expect(hasUpgradeSection("### ⚠️ Upgrade and migration\n\n- **dsh**: x.", "en")).toBe(true);
    expect(hasUpgradeSection("### ⚠️ 升级与迁移\n\n- **dsh**：x。", "zh")).toBe(true);
    expect(hasUpgradeSection(EN, "en")).toBe(false);
    expect(hasUpgradeSection(null, "en")).toBe(false);
  });
});

describe("rewriteReleaseLinksForVersion", () => {
  it("pins repository-relative links from docs/releases to the tag and keeps external links", () => {
    const text =
      "见 [ADR](../adr/0013-share-pstack-home-across-profiles.md#背景)、[工具](../../src/subagent.ts?plain=1#L10-L20)、[邮件](mailto:a@b.c)、[内网](//example.com/x)、[小节](#内部) 和 [站点](https://example.com/x)。";
    expect(rewriteReleaseLinksForVersion(text, "0.8.0", "https://example.org/fork")).toBe(
      "见 [ADR](https://example.org/fork/blob/v0.8.0/docs/adr/0013-share-pstack-home-across-profiles.md#背景)、[工具](https://example.org/fork/blob/v0.8.0/src/subagent.ts?plain=1#L10-L20)、[邮件](mailto:a@b.c)、[内网](//example.com/x)、[小节](#内部) 和 [站点](https://example.com/x)。",
    );
  });

  it("derives repository URLs from package.json repository shapes", () => {
    expect(
      normalizeRepositoryBaseUrl({
        type: "git",
        url: "git+https://github.com/l246804/dsh-pstack.git",
      }),
    ).toBe("https://github.com/l246804/dsh-pstack");
    expect(normalizeRepositoryBaseUrl("https://github.com/a/b")).toBe("https://github.com/a/b");
    expect(() => normalizeRepositoryBaseUrl({ type: "git" })).toThrow("repository URL");
  });
});

describe("release prompt policy", () => {
  it("compares semver prereleases and releases", () => {
    expect(compareVersions("0.7.0-rc.1", "0.7.0")).toBeLessThan(0);
    expect(compareVersions("0.7.0", "0.7.0-rc.1")).toBeGreaterThan(0);
    expect(compareVersions("0.7.0", "0.7.0")).toBe(0);
    expect(compareVersions("0.7.1", "0.7.0")).toBeGreaterThan(0);
    expect(compareVersions("0.7.0-rc-1", "0.7.0-rc-2")).toBeLessThan(0);
    expect(compareVersions("0.7.0-rc-2", "0.7.0-rc-1")).toBeGreaterThan(0);
  });

  it("baselines fresh installs, shows one version for legacy users, and collects versions in range", () => {
    const available = ["0.7.1", "0.7.0", "0.6.1"];
    expect(
      decideReleasePrompt({
        activeVersion: "0.7.1",
        lastSeenVersion: null,
        hasPriorUsage: false,
        availableVersions: available,
      }),
    ).toEqual({ kind: "baseline", version: "0.7.1" });

    expect(
      decideReleasePrompt({
        activeVersion: "0.7.1",
        lastSeenVersion: null,
        hasPriorUsage: true,
        availableVersions: available,
      }),
    ).toEqual({
      kind: "show",
      activeVersion: "0.7.1",
      fromVersion: null,
      versions: ["0.7.1"],
    });

    expect(
      decideReleasePrompt({
        activeVersion: "0.7.1",
        lastSeenVersion: "0.6.1",
        hasPriorUsage: true,
        availableVersions: available,
      }),
    ).toEqual({
      kind: "show",
      activeVersion: "0.7.1",
      fromVersion: "0.6.1",
      versions: ["0.7.1", "0.7.0"],
    });

    expect(
      decideReleasePrompt({
        activeVersion: "0.7.0",
        lastSeenVersion: "0.7.1",
        hasPriorUsage: true,
        availableVersions: available,
      }),
    ).toEqual({ kind: "none" });
  });

  it("never acknowledges a stale tab version", () => {
    expect(shouldRecordAcknowledgement("0.7.0", "0.7.1", "0.6.1")).toBe(false);
    expect(shouldRecordAcknowledgement("0.7.1", "0.7.1", "0.7.0")).toBe(true);
    expect(shouldRecordAcknowledgement("0.7.1", "0.7.1", "0.7.1")).toBe(true);
  });

  it("parses the release status wire contract", () => {
    const status = parseReleaseStatus({
      activeVersion: "0.7.1",
      repositoryUrl: "https://github.com/l246804/dsh-pstack",
      prompt: { kind: "baseline", version: "0.7.1" },
      availableVersions: [{ version: "0.7.1", hasEn: true, hasZh: true, hasUpgrade: true }],
    });
    expect(status.prompt.kind).toBe("baseline");
    expect(() =>
      parseReleaseStatus({
        activeVersion: "bad",
        repositoryUrl: "https://github.com/l246804/dsh-pstack",
        prompt: { kind: "none" },
        availableVersions: [],
      }),
    ).toThrow();
  });
});
