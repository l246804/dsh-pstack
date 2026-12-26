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

  it("restores the notes when the cleanup commit fails after tagging", () => {
    const root = fixture("release-commit-failure", "release.sh");
    const bin = join(root, "bin");
    mkdirSync(bin);
    const notes = join(root, "RELEASE.md");
    writeFileSync(notes, "Prepared notes\n");
    writeFileSync(join(root, "bump.config.json"), "{}\n");
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "release-fixture", version: "1.0.0" }),
    );
    const realGit = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
    executable(
      join(bin, "git"),
      `if [ "$*" = "commit --no-verify -m chore(release): remove released notes -- RELEASE.md" ]; then
      echo "refusing cleanup commit" >&2
      exit 1
    fi
    exec "${realGit}" "$@"`,
    );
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
    git("add", ".");
    git("commit", "-qm", "initial");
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
        "--no-push",
      ],
      {
        cwd: root,
        env: {
          ...process.env,
          PATH: `${bin}:${join(repository, "node_modules", ".bin")}:${process.env.PATH}`,
        },
        encoding: "utf8",
      },
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("restored the file");
    expect(readFileSync(notes, "utf8")).toBe("Prepared notes\n");
    expect(git("rev-parse", "--quiet", "--verify", "v1.0.1^{commit}")).not.toBe("");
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
      `case "$*" in
      *"git/trees/"*) echo '{"truncated":false,"tree":[{"path":"nested/skill-root/SKILL.md"},{"path":"selected/skill-scoped/SKILL.md"},{"path":"elsewhere/skill-scoped/SKILL.md"}]}' ;;
      *--jq*.default_branch*) echo main ;;
      *"sha=old"*) echo old ;;
      *"sha="*) echo head ;;
      *) echo new ;;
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
      expected: "",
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
    const tree = JSON.stringify({
      truncated: false,
      tree: directory ? [{ path: `${directory}/SKILL.md` }] : [],
    });
    executable(
      join(bin, "gh"),
      `case "$*" in
      *"git/trees/"*) echo '${tree}' ;;
      *--jq*.default_branch*) echo main ;;
      *"sha=old"*) echo "${atPin}" ;;
      *"sha="*) echo head ;;
      *) echo new ;;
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

  it("scans every remaining source and exits non-zero when one source is unreadable", () => {
    const root = fixture("upstream-unreadable-source", "upstream-watch.sh");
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
          { source: "gone/gone", ref: "old", skills: ["skill-gone"] },
          { source: "owner/example", ref: "old", skills: ["skill-kept"] },
        ],
      }),
    );
    executable(join(bin, "curl"), 'echo \'{"version":"1.0.0"}\'');
    executable(
      join(bin, "gh"),
      `if [ "$2" = "repos/gone/gone" ]; then
      echo "api error" >&2
      exit 1
    fi
    case "$*" in
      *"git/trees/"*) echo '{"truncated":false,"tree":[{"path":"nested/skill-kept/SKILL.md"}]}' ;;
      *--jq*.default_branch*) echo main ;;
      *"sha=old"*) echo old ;;
      *"sha="*) echo head ;;
      *) echo new ;;
    esac`,
    );
    const result = spawnSync("bash", [join(root, "scripts", "upstream-watch.sh")], {
      cwd: root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      encoding: "utf8",
    });
    expect(result.status, result.stderr).not.toBe(0);
    expect(result.stdout.trim()).toBe(
      "skill-kept|old|new|https://github.com/owner/example/commits/main/nested/skill-kept",
    );
    expect(result.stderr).toContain("gone/gone");
    expect(result.stderr).toContain("the scan is incomplete");
  });

  it("skips a truncated upstream tree instead of reporting false not-found pins", () => {
    const root = fixture("upstream-truncated-tree", "upstream-watch.sh");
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
        skills: [{ source: "owner/example", ref: "old", skills: ["skill-moved"] }],
      }),
    );
    executable(join(bin, "curl"), 'echo \'{"version":"1.0.0"}\'');
    executable(
      join(bin, "gh"),
      `case "$*" in
      *"git/trees/"*) echo '{"truncated":true}' ;;
      *--jq*.default_branch*) echo main ;;
      *"sha=old"*) echo old ;;
      *"sha="*) echo head ;;
      *) echo new ;;
    esac`,
    );
    const result = spawnSync("bash", [join(root, "scripts", "upstream-watch.sh")], {
      cwd: root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      encoding: "utf8",
    });
    expect(result.status, result.stderr).not.toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("owner/example");
    expect(result.stderr).toContain("truncated");
  });
});
