import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  expectedGapLock,
  gapCoverageProblems,
  gapLockProblems,
} from "../playground/scripts/gap-lock-rules.ts";
import { packPluginTarball } from "../playground/scripts/pack-plugin.ts";
import { genuiTarballFileName, verifySri } from "../playground/scripts/fetch-genui.ts";

const temporaryRoots: string[] = [];
afterEach(() => {
  while (temporaryRoots.length > 0) rmSync(temporaryRoots.pop()!, { recursive: true, force: true });
});
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  temporaryRoots.push(dir);
  return dir;
}

describe("playground gap-lock on dsh-wpp scenarios", () => {
  const gaps = [
    { id: "gap-a", status: "confirmed", description: "alpha" },
    { id: "gap-b", status: "rejected", description: "beta" },
  ];
  it("requires every confirmed gap to have a same-id scenario targeting native", () => {
    expect(gapCoverageProblems([], gaps)).toEqual([
      'confirmed gap gap-a has no scenario named "gap-a"',
    ]);
    expect(gapCoverageProblems([{ id: "gap-a", targets: ["adapted"] }], gaps)).toEqual([
      'scenario gap-a for confirmed gap must include "native" in targets',
    ]);
    expect(
      gapCoverageProblems(
        [
          { id: "gap-a", targets: ["native", "native-render"] },
          { id: "regression-only", targets: ["adapted"] },
        ],
        gaps,
      ),
    ).toEqual([]);
  });
  it("detects changed gap descriptions via the digest lock", () => {
    const lock = expectedGapLock(gaps);
    expect(gapLockProblems(gaps, lock)).toEqual([]);
    expect(gapLockProblems([{ ...gaps[0]!, description: "changed" }, gaps[1]!], lock).length).toBe(
      1,
    );
  });
});

describe("playground pack and genui tarball helpers", () => {
  it("packs dsh-pstack into a stable tarball name without deleting genui tarballs", () => {
    const dir = tempDir("playground-pack-");
    const repoDir = join(dir, "repo");
    const vendorDir = join(dir, "vendor");
    mkdirSync(join(repoDir, "dist"), { recursive: true });
    mkdirSync(vendorDir, { recursive: true });
    writeFileSync(join(repoDir, "dist", "index.mjs"), "export default {};\n");
    writeFileSync(
      join(repoDir, "package.json"),
      JSON.stringify({ name: "dsh-pstack", version: "0.0.0-test" }),
    );
    writeFileSync(join(vendorDir, genuiTarballFileName("0.23.1")), "keep-genui");
    writeFileSync(join(vendorDir, "dsh-pstack-old.tgz"), "stale");

    const out = packPluginTarball({ repoDir, vendorDir });
    expect(out.endsWith("dsh-pstack.tgz")).toBe(true);
    expect(existsSync(out)).toBe(true);
    expect(readFileSync(join(vendorDir, genuiTarballFileName("0.23.1")), "utf8")).toBe(
      "keep-genui",
    );
    expect(existsSync(join(vendorDir, "dsh-pstack-old.tgz"))).toBe(false);
  });
  it("verifies sha512 SRI integrity and names the genui tarball deterministically", () => {
    const bytes = Buffer.from("genui");
    const digest = createHash("sha512").update(bytes).digest("base64");
    expect(verifySri(bytes, `sha512-${digest}`)).toBe(true);
    expect(verifySri(bytes, "sha512-invalid")).toBe(false);
    expect(genuiTarballFileName("0.23.1")).toBe("changfenhuang-dsh-genui-0.23.1.tgz");
  });
});
