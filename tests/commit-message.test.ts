import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";

import { commitSubjectProblem } from "../scripts/lib/commit-message.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BIN = join(ROOT, "node_modules", ".bin");
const VPX = join(BIN, process.platform === "win32" ? "vpx.cmd" : "vpx");
const HOOK = join(ROOT, ".vite-hooks", "commit-msg");

function tempMessage(content: string): string {
  const file = join(mkdtempSync(join(tmpdir(), "dsh-pstack-commit-msg-")), "MSG");
  writeFileSync(file, content);
  return file;
}

function run(command: string, args: readonly string[]) {
  return spawnSync(command, [...args], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, PATH: `${BIN}${delimiter}${process.env.PATH ?? ""}` },
  });
}

describe("commit message subjects", () => {
  it.each([
    "feat!: remove the legacy route",
    "fix(client): keep the draft after close",
    "chore(release): 移除工具接口快照",
    "docs(readme): add FAQ entries",
    "Merge branch 'main' into fix/example",
    'Revert "feat: add a shortcut"',
    "fixup! feat: add a shortcut",
    "squash! feat: add a shortcut",
    "amend! feat: add a shortcut",
    `${String.fromCharCode(0xfeff)}feat: add a shortcut`,
    "  feat: add a shortcut",
    "# comment\n\nfeat: add a shortcut\n",
  ])("accepts %s", (message) => {
    expect(commitSubjectProblem(message)).toBeUndefined();
  });

  it.each([
    ["!feat: add a shortcut", "type!:"],
    ["add a shortcut", "Conventional Commits"],
    ["feat:no space", "Conventional Commits"],
    ["", "no subject"],
  ])("rejects %j with an actionable message", (message, expected) => {
    expect(commitSubjectProblem(message)).toContain(expected);
  });
});

describe("check-commit-message script and commit-msg hook", () => {
  it("exits 0 for a valid message and 1 with guidance for invalid ones", { timeout: 60000 }, () => {
    expect(run(VPX, ["scripts/check-commit-message.ts", tempMessage("feat: ok\n")]).status).toBe(0);
    const bad = run(VPX, ["scripts/check-commit-message.ts", tempMessage("add a shortcut\n")]);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("Conventional Commits");
    const bang = run(VPX, ["scripts/check-commit-message.ts", tempMessage("!feat: x\n")]);
    expect(bang.status).toBe(1);
    expect(bang.stderr).toContain("type!:");
  });

  it("accepts amend! subjects through the script", { timeout: 30000 }, () => {
    expect(
      run(VPX, ["scripts/check-commit-message.ts", tempMessage("amend! feat: x\n")]).status,
    ).toBe(0);
  });

  it("exits 2 with usage when no file is given", { timeout: 30000 }, () => {
    const result = run(VPX, ["scripts/check-commit-message.ts"]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Usage:");
  });

  it("reports an unreadable file in one line without a stack trace", { timeout: 30000 }, () => {
    const result = run(VPX, [
      "scripts/check-commit-message.ts",
      join(ROOT, ".tmp", "no-such-commit-message"),
    ]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Cannot read commit message file");
    expect(result.stderr).not.toContain("readFileSync");
  });

  it("runs through .vite-hooks/commit-msg", { timeout: 60000 }, () => {
    expect(run(HOOK, [tempMessage("feat!: ok\n")]).status).toBe(0);
    expect(run(HOOK, [tempMessage("nope\n")]).status).toBe(1);
  });

  it("keeps the hook executable and installable through prepare", () => {
    expect(statSync(HOOK).mode & 0o111).not.toBe(0);
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
      scripts?: Record<string, string>;
    };
    expect(pkg.scripts?.prepare ?? "").toContain("vp config");
  });
});
