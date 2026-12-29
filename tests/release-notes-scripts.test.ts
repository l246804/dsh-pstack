import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import releaseConfig, { shouldSyncReleaseMetadata } from "../bump.config.ts";
import {
  buildGithubReleaseBody,
  checkReleaseNotesArchive,
  pendingReleaseVersion,
} from "../scripts/lib/release-notes.ts";

const ROOT = join(process.cwd(), ".tmp", "release-notes-script-tests");
let seq = 0;

const EN =
  "English summary.\n\n### ✨ Added\n\n- **ui**: Add release dialog. See [ADR](../adr/0001-x.md#goal).\n";
const ZH =
  "中文摘要。\n\n### ✨ 新增\n\n- **ui**：新增发布弹窗。见 [ADR](../adr/0001-x.md#goal)。\n";

function fixture(packageVersion = "0.7.0"): string {
  const root = join(ROOT, `case-${seq++}`);
  mkdirSync(join(root, "docs", "releases"), { recursive: true });
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      version: packageVersion,
      engines: { dsh: ">=0.4.0-alpha.1" },
      repository: { type: "git", url: "git+https://github.com/custom-owner/custom-repo.git" },
    }),
  );
  return root;
}

function writePair(root: string, version: string, en = EN, zh = ZH): void {
  writeFileSync(join(root, "docs", "releases", `${version}.md`), en);
  writeFileSync(join(root, "docs", "releases", `${version}.zh.md`), zh);
}

afterEach(() => {
  rmSync(ROOT, { recursive: true, force: true });
});

describe("release notes scripts", () => {
  it("checks archived files and flags Chinese-only or misaligned releases", () => {
    const root = fixture();
    writePair(root, "0.7.0");
    expect(checkReleaseNotesArchive(root).ok).toBe(true);

    writeFileSync(join(root, "docs", "releases", "0.6.0.zh.md"), ZH);
    const missingEn = checkReleaseNotesArchive(root);
    expect(missingEn.ok).toBe(false);
    expect(missingEn.problems.join("\n")).toContain("missing the English primary document");

    rmSync(join(root, "docs", "releases", "0.6.0.zh.md"));
    writeFileSync(
      join(root, "docs", "releases", "0.6.0.md"),
      "Summary.\n\n### 🐛 Fixed\n\n- **playground**: Internal fix.\n",
    );
    expect(checkReleaseNotesArchive(root).problems.join("\n")).toContain(
      'scope "playground" is not allowed',
    );
  });

  it("renders a bilingual GitHub Release body from archive files with tag-pinned links", () => {
    const root = fixture();
    writePair(root, "0.7.0");
    const body = buildGithubReleaseBody(root, "0.7.0");
    expect(
      body.startsWith(
        "**English** · [简体中文](https://github.com/custom-owner/custom-repo/blob/v0.7.0/docs/releases/0.7.0.zh.md)",
      ),
    ).toBe(true);
    expect(body).toContain(
      "https://github.com/custom-owner/custom-repo/blob/v0.7.0/docs/adr/0001-x.md#goal",
    );
    expect(body).toContain("<details>\n<summary>简体中文</summary>\n\n中文摘要。");
    expect(body.trim().endsWith("</details>")).toBe(true);
  });

  it("runs through pnpm run scripts even when node_modules/.bin is not on PATH (GitHub runner run-step)", () => {
    const runnerBin = join(ROOT, "runner-bin");
    mkdirSync(runnerBin, { recursive: true });
    const pnpmPath = execFileSync("bash", ["-lc", "command -v pnpm"], {
      encoding: "utf8",
    }).trim();
    // Wrapper scripts instead of symlinks: pnpm's shim resolves ../global relative to itself.
    writeFileSync(
      join(runnerBin, "node"),
      `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} "$@"\n`,
      { mode: 0o755 },
    );
    writeFileSync(
      join(runnerBin, "pnpm"),
      `#!/bin/sh\nexec ${JSON.stringify(realpathSync(pnpmPath))} "$@"\n`,
      { mode: 0o755 },
    );
    const check = spawnSync("pnpm", ["run", "release-notes:check"], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: { ...process.env, PATH: `${runnerBin}:/usr/bin:/bin` },
    });
    expect(check.status, check.stderr).toBe(0);
    expect(check.stdout).toContain("Release notes OK");

    const output = join(ROOT, `runner-release-body-${seq++}.md`);
    const gh = spawnSync("pnpm", ["run", "release-notes:github", "--", output], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: { ...process.env, PATH: `${runnerBin}:/usr/bin:/bin` },
    });
    expect(gh.status, gh.stderr).toBe(0);
    expect(readFileSync(output, "utf8")).toContain(
      "https://github.com/l246804/dsh-pstack/blob/v0.7.0/",
    );
  });

  it("skips metadata sync only when bumpp normalizes commit to undefined", () => {
    expect(shouldSyncReleaseMetadata({ commit: { message: "chore: release" } })).toBe(true);
    expect(shouldSyncReleaseMetadata({ commit: undefined, tag: undefined, push: false })).toBe(
      false,
    );
  });

  it("rejects invalid CLI mode combinations via parseOptions", () => {
    const bad = spawnSync("node", ["scripts/release-notes.ts", "--check", "--pending-version"], {
      cwd: process.cwd(),
      encoding: "utf8",
    });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("Usage:");

    const unknown = spawnSync("node", ["scripts/release-notes.ts", "--bogus"], {
      cwd: process.cwd(),
      encoding: "utf8",
    });
    expect(unknown.status).not.toBe(0);
  });

  it("validates the bumpp hook only when a release commit will be created", () => {
    const execute = releaseConfig.execute as (operation: unknown) => Promise<void> | void;
    // No commit option: rehearsal must skip both compatibility writes and notes gates.
    const update = vi.fn();
    void execute({
      options: { commit: undefined, cwd: join(ROOT, "nonexistent") },
      state: { newVersion: "0.8.0", currentVersion: "0.7.0", updatedFiles: [] },
      update,
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("resolves the exact pending draft version and requires committed pairs", () => {
    const root = fixture("0.1.0");
    writePair(root, "0.2.0");
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
    git("init", "-q", "--initial-branch=main");
    git("config", "user.name", "Fixture");
    git("config", "user.email", "fixture@example.invalid");
    git("add", ".");
    git("commit", "-qm", "initial");
    expect(pendingReleaseVersion(root)).toBe("0.2.0");

    writeFileSync(
      join(root, "docs", "releases", "0.2.0.md"),
      EN.replace("English summary.", "English summary (revised)."),
    );
    expect(() => pendingReleaseVersion(root)).toThrow("uncommitted");
  });
});
