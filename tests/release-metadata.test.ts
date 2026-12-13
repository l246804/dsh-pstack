import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  RELEASE_METADATA_FILES,
  releaseMetadata,
  syncMetadata,
  syncReleaseMetadata,
  verifyMetadata,
} from "../scripts/release-metadata.ts";
import { shouldSyncReleaseMetadata } from "../bump.config.ts";

const ROOT = join(process.cwd(), ".tmp", "release-metadata-tests");
const EN_HEADER = "| dsh-pstack release | pstack version |";
const ZH_HEADER = "| dsh-pstack 发布版本 | pstack 版本 |";

function group(dsh: string, rows: Array<[string, string]>, header = EN_HEADER): string {
  return [
    `**DSH \`${dsh}\`**`,
    "",
    header,
    "|---|---|",
    ...rows.map(([release, pstack]) => `| \`${release}\` | \`${pstack}\` |`),
  ].join("\n");
}

function document(heading: string, intro: string, groups: string[], tail = ""): string {
  const parts = [heading, "", intro];
  for (const block of groups) parts.push("", block);
  if (tail !== "") parts.push("", tail);
  return `${parts.join("\n")}\n`;
}

function badge(version: string): string {
  return `<img src="https://img.shields.io/badge/dsh-%3E%3D0.2.2--rc.1-1f6feb?style=flat-square" alt="dsh >=0.2.2-rc.1" />
<a href="https://github.com/cursor/plugins/tree/main/pstack"><img src="https://img.shields.io/badge/pstack-${version}-d97706?style=flat-square" alt="pstack ${version}" /></a>`;
}

function releasedReadme(badgeVersion: string, release: string, pstack: string, zh = false): string {
  const heading = zh ? "## 📦 兼容性" : "## 📦 Compatibility";
  const intro = zh ? "说明。" : "Intro.";
  const header = zh ? ZH_HEADER : EN_HEADER;
  return `${badge(badgeVersion)}\n\n${document(heading, intro, [
    group(">=0.2.2-rc.1", [[release, pstack]], header),
  ])}`;
}

function readme(badgeVersion = "0.15.36", zh = false): string {
  const header = zh ? ZH_HEADER : EN_HEADER;
  return `${badge(badgeVersion)}\n\n${document(
    zh ? "## 📦 兼容性" : "## 📦 Compatibility",
    zh ? "说明。" : "Intro.",
    [
      group(">=0.2.2-rc.1", [["0.3.1", "0.15.36"]], header),
      group(">=0.2.1-rc.5", [["0.2.2", "0.15.36"]], header),
      group(">=0.2.0", [["0.1.0", "0.15.29"]], header),
    ],
    zh ? "见尾部。" : "See tail.",
  )}`;
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(join(ROOT, path), `${JSON.stringify(value, null, 2)}\n`);
}

function prepare(): void {
  mkdirSync(join(ROOT, "native"), { recursive: true });
  mkdirSync(join(ROOT, "docs"), { recursive: true });
  writeJson("package.json", { version: "0.4.0", engines: { dsh: ">=0.2.2-rc.1" } });
  writeJson("native/upstream.lock.json", { pstackVersion: "0.15.36" });
  writeFileSync(join(ROOT, "README.md"), readme());
  writeFileSync(join(ROOT, "README.zh.md"), readme(undefined, true));
  writeFileSync(
    join(ROOT, "docs", "compatibility-history.md"),
    document("## 📦 Compatibility history", "Older.", []),
  );
  writeFileSync(
    join(ROOT, "docs", "compatibility-history.zh.md"),
    document("## 📦 兼容历史", "更早。", []),
  );
}

function meta(version: string, dshRange = ">=0.2.2-rc.1", pstackVersion = "0.15.36") {
  return { version, dshRange, pstackVersion };
}

function read(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

afterEach(() => {
  rmSync(ROOT, { recursive: true, force: true });
});

describe("release metadata", () => {
  it("syncs release metadata whenever a release commit will be created", () => {
    expect(shouldSyncReleaseMetadata({})).toBe(false);
    expect(shouldSyncReleaseMetadata({ tag: {} })).toBe(false);
    expect(shouldSyncReleaseMetadata({ commit: {} })).toBe(true);
    expect(shouldSyncReleaseMetadata({ commit: {}, tag: {} })).toBe(true);
  });

  it("reads the version, DSH range, and pstack version", () => {
    prepare();
    expect(releaseMetadata((path) => JSON.parse(readFileSync(join(ROOT, path), "utf8")))).toEqual(
      meta("0.4.0"),
    );
  });

  it("rejects an invalid package version", () => {
    prepare();
    writeJson("package.json", { version: "nope", engines: { dsh: ">=0.2.2-rc.1" } });
    expect(() =>
      releaseMetadata((path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"))),
    ).toThrow("invalid release version");
  });

  it("treats an unreleased DSH range as pending", () => {
    prepare();
    const next = meta("0.4.0", ">=0.2.2-rc.2", "0.15.36");
    syncMetadata(next, ROOT);
    expect(verifyMetadata(next, ROOT)).toEqual({
      pending: true,
      releases: [],
    });
  });

  it("checks DSH badges even when the new range has no published group", () => {
    prepare();
    expect(() => verifyMetadata(meta("0.4.0", ">=0.2.3-alpha.3"), ROOT)).toThrow(
      "README.md badges are stale",
    );
  });

  it.each([undefined, "", "   "])("rejects missing or empty engines.dsh: %s", (dsh) => {
    prepare();
    writeJson("package.json", { version: "0.4.0", engines: { dsh } });
    expect(() => releaseMetadata((path) => JSON.parse(read(path)))).toThrow(
      "package.json must declare engines.dsh",
    );
  });

  it("syncs the full manifest range without changing any release records", () => {
    prepare();
    const before = new Map(RELEASE_METADATA_FILES.map((file) => [file, read(file)]));
    const next = meta("0.4.0", ">=0.2.3-alpha.3 <0.3.0 || >=1.0.0", "0.15.48");
    writeJson("package.json", { version: next.version, engines: { dsh: next.dshRange } });
    writeJson("native/upstream.lock.json", { pstackVersion: next.pstackVersion });
    syncMetadata(
      releaseMetadata((path) => JSON.parse(read(path))),
      ROOT,
    );
    for (const file of ["README.md", "README.zh.md"]) {
      expect(read(file)).toContain(
        "badge/dsh-%3E%3D0.2.3--alpha.3%20%3C0.3.0%20%7C%7C%20%3E%3D1.0.0-1f6feb",
      );
      expect(read(file)).toContain('alt="dsh >=0.2.3-alpha.3 &lt;0.3.0 || >=1.0.0"');
      expect(read(file)).toContain("badge/pstack-0.15.36-d97706");
    }
    const withoutDshBadge = (text: string): string =>
      text.replace(/^<img src="https:\/\/img\.shields\.io\/badge\/dsh-[^\n]+$/gm, "");
    for (const [file, original] of before) {
      expect(withoutDshBadge(read(file))).toBe(withoutDshBadge(original));
    }
    expect(verifyMetadata(next, ROOT)).toEqual({ pending: true, releases: [] });
    const synced = new Map(RELEASE_METADATA_FILES.map((file) => [file, read(file)]));
    syncMetadata(next, ROOT);
    for (const [file, original] of synced) expect(read(file)).toBe(original);
  });

  it("keeps the CLI sync separate from publication and makes --check read-only", () => {
    prepare();
    for (const file of [
      "release-metadata.ts",
      "lib/cli.ts",
      "lib/compatibility.ts",
      "lib/readme-badges.ts",
    ]) {
      const target = join(ROOT, "scripts", file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(process.cwd(), "scripts", file), target);
    }
    writeJson("package.json", { version: "0.4.0", engines: { dsh: ">=0.2.3-alpha.3" } });
    const cli = join(ROOT, "scripts/release-metadata.ts");
    const before = new Map(RELEASE_METADATA_FILES.map((file) => [file, read(file)]));
    const run = (...args: string[]): string =>
      execFileSync("vpx", [cli, ...args], { encoding: "utf8", stdio: "pipe" });
    expect(() => run("--check")).toThrow();
    expect(() => run("--release")).toThrow();
    for (const [file, original] of before) expect(read(file)).toBe(original);
    expect(run()).toContain("README badges synced");
    expect(run("--check")).toContain("will be added to compatibility tables on release");
    for (const [file, original] of before) {
      const content = read(file)
        .replaceAll("0.2.3--alpha.3", "0.2.2--rc.1")
        .replaceAll("0.2.3-alpha.3", "0.2.2-rc.1");
      expect(content).toBe(original);
    }
  });

  it("rejects a missing DSH badge before writing any release files", () => {
    prepare();
    writeFileSync(
      join(ROOT, "README.zh.md"),
      readme(undefined, true).replace(/<img[^\n]+dsh[^\n]+\n/, ""),
    );
    const before = new Map(RELEASE_METADATA_FILES.map((file) => [file, read(file)]));
    expect(() => syncReleaseMetadata(meta("0.4.0", ">=0.2.3-alpha.3"), ROOT)).toThrow(
      "README.zh.md dsh badge is missing",
    );
    for (const [file, original] of before) expect(read(file)).toBe(original);
  });

  it("escapes prerelease pstack versions in the badge URL", () => {
    prepare();
    const next = meta("0.4.0", ">=0.2.3-alpha.3", "0.16.0-rc.1");
    syncReleaseMetadata(next, ROOT);
    expect(read("README.md")).toContain("badge/pstack-0.16.0--rc.1-d97706");
    expect(read("README.md")).toContain('alt="pstack 0.16.0-rc.1"');
    expect(verifyMetadata(next, ROOT)).toEqual({ pending: false, releases: ["`0.4.0`"] });
  });

  it("writes the release DSH range and pstack version into localized README badges", () => {
    prepare();
    syncReleaseMetadata(meta("0.4.0", ">=0.2.2-rc.2", "0.15.48"), ROOT);
    for (const file of ["README.md", "README.zh.md"]) {
      const text = read(file);
      expect(text, `${file} should carry the new badge version`).toContain(
        "badge/pstack-0.15.48-d97706",
      );
      expect(text).toContain('alt="pstack 0.15.48"');
      expect(text).not.toContain("pstack-0.15.36-d97706");
      expect(text).toContain("badge/dsh-%3E%3D0.2.2--rc.2-1f6feb");
      expect(text).toContain('alt="dsh >=0.2.2-rc.2"');
    }
  });

  it("rejects a README badge that does not match the newest release", () => {
    prepare();
    writeFileSync(join(ROOT, "README.zh.md"), readme("0.15.43", true));
    expect(() => verifyMetadata(meta("0.4.0"), ROOT)).toThrow("README.zh.md badges are stale");
  });

  it("keeps a released row when the pin moves ahead of it", () => {
    prepare();
    writeFileSync(join(ROOT, "README.md"), releasedReadme("0.15.36", "0.4.0", "0.15.36"));
    writeFileSync(join(ROOT, "README.zh.md"), releasedReadme("0.15.36", "0.4.0", "0.15.36", true));
    expect(verifyMetadata(meta("0.4.0", ">=0.2.2-rc.1", "0.15.48"), ROOT)).toEqual({
      pending: false,
      releases: ["`0.4.0`"],
    });
  });

  it("refuses to rewrite a released row for a new pin", () => {
    prepare();
    writeFileSync(join(ROOT, "README.md"), releasedReadme("0.15.36", "0.4.0", "0.15.36"));
    writeFileSync(join(ROOT, "README.zh.md"), releasedReadme("0.15.36", "0.4.0", "0.15.36", true));
    expect(() => syncReleaseMetadata(meta("0.4.0", ">=0.2.2-rc.1", "0.15.48"), ROOT)).toThrow(
      "0.4.0 already shipped pstack 0.15.36",
    );
  });

  it.each([">=0.2.2-rc.2", ">=0.2.1-rc.5"])(
    "refuses to reuse a released version under DSH %s",
    (range) => {
      prepare();
      const before = read("README.md");
      expect(() => syncReleaseMetadata(meta("0.3.1", range, "0.15.36"), ROOT)).toThrow(
        "0.3.1 already appears under DSH >=0.2.2-rc.1; bump the package version before changing its DSH group",
      );
      expect(read("README.md")).toBe(before);
    },
  );

  it("rejects a README without the pstack badge", () => {
    prepare();
    writeFileSync(
      join(ROOT, "README.md"),
      readme().replace(/<a href="https:\/\/github.com\/cursor[^\n]+/, ""),
    );
    expect(() => verifyMetadata(meta("0.4.0"), ROOT)).toThrow("README.md pstack badge is missing");
  });

  it("appends a new DSH group and moves the oldest range into history", () => {
    prepare();
    const next = meta("0.4.0", ">=0.2.2-rc.2", "0.15.43");
    expect(syncReleaseMetadata(next, ROOT)).toEqual({ addedRow: true, releases: ["`0.4.0`"] });
    expect(verifyMetadata(next, ROOT)).toEqual({ pending: false, releases: ["`0.4.0`"] });

    const readme = read("README.md");
    expect(readme).toContain("**DSH `>=0.2.2-rc.2`**");
    expect(readme).toContain("**DSH `>=0.2.2-rc.1`**");
    expect(readme).toContain("**DSH `>=0.2.1-rc.5`**");
    expect(readme).not.toContain("**DSH `>=0.2.0`**");

    const history = read("docs/compatibility-history.md");
    expect(history).toContain("**DSH `>=0.2.0`**");
    expect(history).not.toContain("**DSH `>=0.2.2-rc.1`**");
  });

  it("lists every file the release sync rewrites so the commit includes them", () => {
    expect([...RELEASE_METADATA_FILES].sort()).toEqual(
      [
        "README.md",
        "README.zh.md",
        "docs/compatibility-history.md",
        "docs/compatibility-history.zh.md",
      ].sort(),
    );

    prepare();
    const before = new Map(RELEASE_METADATA_FILES.map((file) => [file, read(file)]));
    syncReleaseMetadata(meta("0.4.0", ">=0.2.2-rc.2", "0.15.43"), ROOT);
    for (const file of RELEASE_METADATA_FILES) {
      expect(read(file), `${file} should be rewritten by the release sync`).not.toBe(
        before.get(file),
      );
    }
  });

  it("preserves the real README layout and history prose across an idempotent release sync", () => {
    for (const file of RELEASE_METADATA_FILES) {
      const target = join(ROOT, file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(process.cwd(), file), target);
    }
    const current = releaseMetadata();
    const [major, minor, patch] = current.version.split(".");
    const next = { ...current, version: `${major}.${minor}.${Number.parseInt(patch, 10) + 1}` };
    const before = new Map(RELEASE_METADATA_FILES.map((file) => [file, read(file)]));

    const withoutReleaseMetadata = (text: string): string =>
      text
        .replace(
          /<img src="https:\/\/img\.shields\.io\/badge\/(?:dsh|pstack)-[^"]+"(?:[^">]|"[^"]*")*\/>/g,
          "",
        )
        .replace(/^\*\*DSH .+\*\*\n(?:\n|\|[^\n]+\n)*/gm, "");

    syncReleaseMetadata(next, ROOT);
    expect(verifyMetadata(next, ROOT)).toMatchObject({
      pending: false,
      releases: expect.arrayContaining([`\`${next.version}\``]),
    });
    for (const [file, original] of before) {
      expect(withoutReleaseMetadata(read(file)), `${file} should preserve all other content`).toBe(
        withoutReleaseMetadata(original),
      );
    }
    for (const file of ["README.md", "README.zh.md"]) {
      expect(read(file)).toContain(`| \`${next.version}\` | \`${next.pstackVersion}\` |`);
    }

    const synced = new Map(RELEASE_METADATA_FILES.map((file) => [file, read(file)]));
    syncReleaseMetadata(next, ROOT);
    for (const [file, firstSync] of synced) {
      expect(read(file), `${file} should not change on a repeated sync`).toBe(firstSync);
    }
  });

  it("appends a new release and keeps every earlier release in the same minor", () => {
    prepare();
    const next = meta("0.3.2", ">=0.2.2-rc.1", "0.15.36");
    expect(syncReleaseMetadata(next, ROOT)).toEqual({
      addedRow: false,
      releases: ["`0.3.2`", "`0.3.1`"],
    });
    expect(verifyMetadata(next, ROOT)).toEqual({
      pending: false,
      releases: ["`0.3.2`", "`0.3.1`"],
    });
    const readme = read("README.md");
    expect(readme).toContain("| `0.3.2` | `0.15.36` |");
    expect(readme).toContain("| `0.3.1` | `0.15.36` |");
  });

  it("keeps a same-minor prerelease row when a newer prerelease ships", () => {
    mkdirSync(join(ROOT, "native"), { recursive: true });
    mkdirSync(join(ROOT, "docs"), { recursive: true });
    writeJson("package.json", { version: "0.6.0-rc.3", engines: { dsh: ">=0.2.3-alpha.3" } });
    writeJson("native/upstream.lock.json", { pstackVersion: "0.15.51" });
    const localReadme = (heading: string, intro: string, header: string): string =>
      `${badge("0.15.49")}\n\n${document(heading, intro, [
        group(">=0.2.3-alpha.3", [["0.6.0-rc.2", "0.15.49"]], header),
      ])}`;
    writeFileSync(join(ROOT, "README.md"), localReadme("## 📦 Compatibility", "Intro.", EN_HEADER));
    writeFileSync(join(ROOT, "README.zh.md"), localReadme("## 📦 兼容性", "说明。", ZH_HEADER));
    writeFileSync(
      join(ROOT, "docs", "compatibility-history.md"),
      document("## 📦 Compatibility history", "Older.", []),
    );
    writeFileSync(
      join(ROOT, "docs", "compatibility-history.zh.md"),
      document("## 📦 兼容历史", "更早。", []),
    );

    const next = meta("0.6.0-rc.3", ">=0.2.3-alpha.3", "0.15.51");
    expect(syncReleaseMetadata(next, ROOT)).toEqual({
      addedRow: false,
      releases: ["`0.6.0-rc.3`", "`0.6.0-rc.2`"],
    });
    expect(verifyMetadata(next, ROOT)).toEqual({
      pending: false,
      releases: ["`0.6.0-rc.3`", "`0.6.0-rc.2`"],
    });
    for (const file of ["README.md", "README.zh.md"]) {
      const text = read(file);
      const rc3 = text.indexOf("| `0.6.0-rc.3` | `0.15.51` |");
      const rc2 = text.indexOf("| `0.6.0-rc.2` | `0.15.49` |");
      expect(rc3).toBeGreaterThan(-1);
      expect(rc2).toBeGreaterThan(-1);
      expect(rc3).toBeLessThan(rc2);
    }
  });

  it("rejects localized tables that differ", () => {
    prepare();
    writeFileSync(
      join(ROOT, "README.zh.md"),
      readme(undefined, true).replace("`0.3.1`", "`0.9.9`"),
    );
    expect(() => verifyMetadata(meta("0.4.0"), ROOT)).toThrow(
      "Localized compatibility tables differ",
    );
  });
});
