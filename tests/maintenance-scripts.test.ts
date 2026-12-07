import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vite-plus/test";

const repository = process.cwd();
const scratch = join(repository, ".tmp");
mkdirSync(scratch, { recursive: true });
const temporary = mkdtempSync(join(scratch, "maintenance-scripts-"));
afterAll(() => rmSync(temporary, { recursive: true, force: true }));

function fixture(name: string, script: string): string {
  const root = join(temporary, name);
  mkdirSync(join(root, "scripts"), { recursive: true });
  copyFileSync(join(repository, "scripts", script), join(root, "scripts", script));
  return root;
}

function executable(file: string, content: string): void {
  writeFileSync(file, `#!/usr/bin/env bash\nset -euo pipefail\n${content}\n`, { mode: 0o755 });
}

describe("maintenance scripts", () => {
  it.each([
    { mode: "without-tag", flags: ["--no-tag", "--no-push"], tagged: false, pushed: false },
    { mode: "local-tag", flags: ["--no-push"], tagged: true, pushed: false },
    { mode: "published-tag", flags: [], tagged: true, pushed: true },
  ])("consumes notes only for a new release tag ($mode)", ({ mode, flags, tagged, pushed }) => {
    const root = fixture(`release-${mode}`, "release.sh");
    const remote = join(temporary, `remote-${mode}.git`);
    const git = (...args: string[]): string =>
      execFileSync("git", args, {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    git("init", "-q", "--initial-branch=main");
    git("config", "user.name", "Fixture");
    git("config", "user.email", "fixture@example.invalid");
    git("config", "commit.gpgsign", "false");
    git("config", "tag.gpgsign", "false");
    git("config", "core.hooksPath", "/dev/null");
    const notes = join(root, "RELEASE.md");
    writeFileSync(notes, "Prepared notes\n");
    writeFileSync(join(root, "bump.config.json"), "{}\n");
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "release-fixture", version: "1.0.0" }),
    );
    git("add", ".");
    git("commit", "-qm", "initial");
    git("init", "-q", "--bare", remote);
    git("remote", "add", "origin", remote);
    git("push", "-qu", "origin", "main");
    const before = git("rev-parse", "HEAD");
    const result = spawnSync(
      "bash",
      [
        join(root, "scripts", "release.sh"),
        "patch",
        "--configFilePath",
        join(root, "bump.config.json"),
        "--yes",
        "--ignore-scripts",
        "--no-verify",
        ...flags,
      ],
      {
        cwd: root,
        env: {
          ...process.env,
          PATH: `${join(repository, "node_modules", ".bin")}:${process.env.PATH}`,
        },
        encoding: "utf8",
      },
    );
    if (result.status !== 0) throw new Error(result.stdout + result.stderr);
    expect(result.status).toBe(0);
    expect(existsSync(notes)).toBe(!tagged);
    const remoteHead = git("--git-dir", remote, "rev-parse", "refs/heads/main");
    expect(remoteHead).toBe(pushed ? git("rev-parse", "HEAD") : before);
    if (tagged) expect(git("show", "v1.0.1:RELEASE.md")).toBe("Prepared notes");
    else expect(readFileSync(notes, "utf8")).toBe("Prepared notes\n");
  });

  it.each(["--help", "-h", "--version", "-v"])(
    "forwards %s without consuming release notes or invoking git",
    (flag) => {
      const root = fixture(`release-${flag.replaceAll("-", "")}`, "release.sh");
      const bin = join(root, "bin");
      mkdirSync(bin);
      const notes = join(root, "RELEASE.md");
      writeFileSync(notes, "Prepared notes\n");
      executable(join(bin, "bumpp"), 'printf "bumpp %s\\n" "$*"');
      executable(join(bin, "git"), 'echo "git must not run" >&2; exit 99');
      const result = spawnSync("bash", [join(root, "scripts", "release.sh"), flag], {
        cwd: root,
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
        encoding: "utf8",
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toBe(`bumpp ${flag}\n`);
      expect(readFileSync(notes, "utf8")).toBe("Prepared notes\n");
    },
  );

  it("rejects an empty release notes file before bumping", () => {
    const root = fixture("release-empty-notes", "release.sh");
    const notes = join(root, "RELEASE.md");
    writeFileSync(notes, "");
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "fixture", version: "1.0.0" }),
    );
    const result = spawnSync("bash", [join(root, "scripts", "release.sh"), "patch"], {
      cwd: root,
      env: {
        ...process.env,
        PATH: `${join(repository, "node_modules", ".bin")}:${process.env.PATH}`,
      },
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("missing or empty");
  });

  it("compares skills from repository roots and filters explicitly scoped sources", () => {
    const root = fixture("upstream-watch", "upstream-watch.sh");
    const bin = join(root, "bin");
    mkdirSync(bin);
    mkdirSync(join(root, "native"));
    mkdirSync(join(root, "skills"));
    writeFileSync(
      join(root, "native", "upstream.lock.json"),
      JSON.stringify({ pstackVersion: "1.0.0" }),
    );
    writeFileSync(
      join(root, "skills", "package.json"),
      JSON.stringify({
        skills: [
          { source: "owner/whole", ref: "old", skills: ["skill-root"] },
          { source: "owner/scoped/selected", ref: "old", skills: ["skill-scoped"] },
        ],
      }),
    );
    executable(join(bin, "curl"), 'echo \'{"version":"1.0.0"}\'');
    executable(
      join(bin, "gh"),
      `case "$2" in
      */git/trees/*) printf '%s\\n' 'nested/skill-root/SKILL.md' 'selected/skill-scoped/SKILL.md' 'elsewhere/skill-scoped/SKILL.md' ;;
      */commits*sha=*) echo old ;;
      */commits*) echo new ;;
      *) echo main ;;
    esac`,
    );
    const result = spawnSync("bash", [join(root, "scripts", "upstream-watch.sh")], {
      cwd: root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.trim().split("\n")).toEqual([
      "skill-root|old|new|https://github.com/owner/whole/commits/main/nested/skill-root",
      "skill-scoped|old|new|https://github.com/owner/scoped/commits/main/selected/skill-scoped",
    ]);
  });

  it.each([
    {
      name: "moved within the repository",
      source: "owner/example",
      directory: "relocated/skill-moved",
      atPin: "",
      expected:
        "skill-moved|old|new|https://github.com/owner/example/commits/main/relocated/skill-moved",
    },
    {
      name: "moved within the selected subtree",
      source: "owner/example/selected",
      directory: "selected/relocated/skill-moved",
      atPin: "",
      expected:
        "skill-moved|old|new|https://github.com/owner/example/commits/main/selected/relocated/skill-moved",
    },
    {
      name: "moved outside the selected subtree",
      source: "owner/example/selected",
      directory: "elsewhere/skill-moved",
      atPin: "",
      expected: "skill-moved|old|not found|owner/example/selected",
    },
    {
      name: "removed from upstream",
      source: "owner/example",
      directory: "",
      atPin: "",
      expected: "skill-moved|old|not found|owner/example",
    },
    {
      name: "unchanged since the pin",
      source: "owner/example",
      directory: "nested/skill-moved",
      atPin: "new",
      expected: "all upstream pins are current",
    },
  ])("detects upstream skill movement ($name)", ({ name, source, directory, atPin, expected }) => {
    const root = fixture(`upstream-${name.replaceAll(" ", "-")}`, "upstream-watch.sh");
    const bin = join(root, "bin");
    mkdirSync(bin);
    mkdirSync(join(root, "native"));
    mkdirSync(join(root, "skills"));
    writeFileSync(
      join(root, "native", "upstream.lock.json"),
      JSON.stringify({ pstackVersion: "1.0.0" }),
    );
    writeFileSync(
      join(root, "skills", "package.json"),
      JSON.stringify({ skills: [{ source, ref: "old", skills: ["skill-moved"] }] }),
    );
    executable(join(bin, "curl"), 'echo \'{"version":"1.0.0"}\'');
    executable(
      join(bin, "gh"),
      `case "$2" in
      */git/trees/*) echo "${directory ? `${directory}/SKILL.md` : ""}" ;;
      */commits*sha=*) echo "${atPin}" ;;
      */commits*) echo new ;;
      *) echo main ;;
    esac`,
    );
    const result = spawnSync("bash", [join(root, "scripts", "upstream-watch.sh")], {
      cwd: root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe(expected);
  });
});
