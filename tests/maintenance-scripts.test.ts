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

const RELEASE_NOTES_EN = "A focused release.\n\n### ✨ Added\n\n- **skills**: New behaviour.\n";
const RELEASE_NOTES_ZH = "一次专注的发布。\n\n### ✨ 新增\n\n- **skills**：新行为。\n";

function releaseFixture(name: string): string {
  const root = join(temporary, name);
  mkdirSync(join(root, "scripts", "lib"), { recursive: true });
  copyFileSync(join(repository, "scripts", "release.sh"), join(root, "scripts", "release.sh"));
  copyFileSync(
    join(repository, "scripts", "release-notes.ts"),
    join(root, "scripts", "release-notes.ts"),
  );
  copyFileSync(
    join(repository, "scripts", "lib", "cli.ts"),
    join(root, "scripts", "lib", "cli.ts"),
  );
  copyFileSync(
    join(repository, "scripts", "lib", "release-notes.ts"),
    join(root, "scripts", "lib", "release-notes.ts"),
  );
  mkdirSync(join(root, "src", "release-notes"), { recursive: true });
  for (const file of ["format.ts", "policy.ts"]) {
    copyFileSync(
      join(repository, "src", "release-notes", file),
      join(root, "src", "release-notes", file),
    );
  }
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "release-fixture", version: "0.1.0", type: "module" }),
  );
  return root;
}

function writeReleaseNotes(
  root: string,
  version: string,
  languages: readonly ("en" | "zh")[] = ["en", "zh"],
): void {
  mkdirSync(join(root, "docs", "releases"), { recursive: true });
  if (languages.includes("en")) {
    writeFileSync(join(root, "docs", "releases", `${version}.md`), RELEASE_NOTES_EN);
  }
  if (languages.includes("zh")) {
    writeFileSync(join(root, "docs", "releases", `${version}.zh.md`), RELEASE_NOTES_ZH);
  }
}

function initialiseGit(root: string): (...args: string[]) => string {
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
  return git;
}

function releaseIntegrationFixture(name: string): string {
  const root = releaseFixture(name);
  mkdirSync(join(root, "docs"), { recursive: true });
  mkdirSync(join(root, "native"), { recursive: true });
  copyFileSync(join(repository, "bump.config.ts"), join(root, "bump.config.ts"));
  copyFileSync(
    join(repository, "scripts", "release-metadata.ts"),
    join(root, "scripts", "release-metadata.ts"),
  );
  copyFileSync(
    join(repository, "scripts", "lib", "compatibility.ts"),
    join(root, "scripts", "lib", "compatibility.ts"),
  );
  copyFileSync(
    join(repository, "scripts", "lib", "readme-badges.ts"),
    join(root, "scripts", "lib", "readme-badges.ts"),
  );
  copyFileSync(join(repository, "README.md"), join(root, "README.md"));
  copyFileSync(join(repository, "README.zh.md"), join(root, "README.zh.md"));
  copyFileSync(
    join(repository, "docs", "compatibility-history.md"),
    join(root, "docs", "compatibility-history.md"),
  );
  copyFileSync(
    join(repository, "docs", "compatibility-history.zh.md"),
    join(root, "docs", "compatibility-history.zh.md"),
  );
  copyFileSync(
    join(repository, "native", "upstream.lock.json"),
    join(root, "native", "upstream.lock.json"),
  );
  copyFileSync(join(repository, "package.json"), join(root, "package.json"));
  return root;
}

describe("maintenance scripts", () => {
  it.each([
    { mode: "without-tag", flags: ["--no-tag", "--no-push"], tagged: false, pushed: false },
    { mode: "local-tag", flags: ["--no-push"], tagged: true, pushed: false },
    { mode: "published-tag", flags: [], tagged: true, pushed: true },
  ])(
    "ships the committed release notes archive without a cleanup commit ($mode)",
    ({ mode, flags, tagged, pushed }) => {
      const root = releaseIntegrationFixture(`release-${mode}`);
      const remote = join(temporary, `remote-${mode}.git`);
      const git = initialiseGit(root);
      writeReleaseNotes(root, "0.8.0");
      git("add", ".");
      git("commit", "-qm", "docs: prepare 0.8.0 notes");
      git("init", "-q", "--bare", remote);
      git("remote", "add", "origin", remote);
      git("push", "-qu", "origin", "main");
      const before = git("rev-parse", "HEAD");
      const result = spawnSync(
        "bash",
        [
          join(root, "scripts", "release.sh"),
          "--configFilePath",
          join(root, "bump.config.ts"),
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
      expect(existsSync(join(root, "docs", "releases", "0.8.0.md"))).toBe(true);
      expect(readFileSync(join(root, "docs", "releases", "0.8.0.zh.md"), "utf8")).toBe(
        RELEASE_NOTES_ZH,
      );
      const head = git("rev-parse", "HEAD");
      if (tagged) {
        expect(git("rev-parse", "v0.8.0^{commit}")).toBe(head);
        expect(git("show", "v0.8.0:docs/releases/0.8.0.md")).toContain("A focused release.");
        expect(git("log", "-1", "--format=%s")).not.toContain("remove released notes");
      } else {
        const tag = spawnSync("git", ["rev-parse", "--verify", "--quiet", "v0.8.0^{commit}"], {
          cwd: root,
          encoding: "utf8",
        });
        expect(tag.status).not.toBe(0);
      }
      const remoteHead = git("--git-dir", remote, "rev-parse", "refs/heads/main");
      expect(remoteHead).toBe(pushed ? head : before);
      if (pushed) {
        expect(git("--git-dir", remote, "rev-parse", "refs/tags/v0.8.0^{commit}")).toBe(head);
      }
    },
  );

  it.each(["--help", "-h", "--version", "-v"])(
    "forwards %s without consuming release notes or invoking git",
    (flag) => {
      const root = fixture(`release-${flag.replaceAll("-", "")}`, "release.sh");
      const bin = join(root, "bin");
      mkdirSync(bin);
      executable(join(bin, "bumpp"), 'printf "bumpp %s\\n" "$*"');
      executable(join(bin, "git"), 'echo "git must not run" >&2; exit 99');
      const result = spawnSync("bash", [join(root, "scripts", "release.sh"), flag], {
        cwd: root,
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
        encoding: "utf8",
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toBe(`bumpp ${flag}\n`);
    },
  );

  function runReleaseWithFakeBumpp(
    name: string,
    prepare: (root: string, git: (...args: string[]) => string) => void,
    args: string[] = [],
  ): { status: number | null; stderr: string; bumppArgs: string } {
    const root = releaseFixture(name);
    const bin = join(root, "bin");
    mkdirSync(bin);
    const bumppLog = join(root, "bumpp.args");
    executable(join(bin, "bumpp"), `printf "%s\\n" "$*" > ${JSON.stringify(bumppLog)}\n`);
    const git = initialiseGit(root);
    prepare(root, git);
    const result = spawnSync("bash", [join(root, "scripts", "release.sh"), ...args], {
      cwd: root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      encoding: "utf8",
    });
    return {
      status: result.status,
      stderr: result.stderr,
      bumppArgs: existsSync(bumppLog) ? readFileSync(bumppLog, "utf8").trim() : "",
    };
  }

  it("appends the exact draft version when bumpp arguments omit it, and rejects relative bump types", () => {
    const ok = runReleaseWithFakeBumpp(
      "release-default-target",
      (root, git) => {
        writeReleaseNotes(root, "0.2.0");
        git("add", ".");
        git("commit", "-qm", "prepare");
      },
      ["--no-push"],
    );
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.bumppArgs).toBe("--no-push 0.2.0");

    const patch = runReleaseWithFakeBumpp(
      "release-relative-type",
      (root, git) => {
        writeReleaseNotes(root, "0.2.0");
        git("add", ".");
        git("commit", "-qm", "prepare");
      },
      ["patch"],
    );
    expect(patch.status).not.toBe(0);
    expect(patch.bumppArgs).toBe("");
    expect(patch.stderr).toContain("run: vp run release 0.2.0");

    const wrongVersion = runReleaseWithFakeBumpp(
      "release-wrong-target",
      (root, git) => {
        writeReleaseNotes(root, "0.2.0");
        git("add", ".");
        git("commit", "-qm", "prepare");
      },
      ["0.3.0"],
    );
    expect(wrongVersion.status).not.toBe(0);
    expect(wrongVersion.bumppArgs).toBe("");
  });

  it.each([
    { name: "flag space", args: ["--release", "0.2.0", "--no-push"] },
    { name: "flag equals", args: ["--release=0.2.0", "--no-push"] },
  ])("accepts an explicit matching --release target ($name)", ({ name, args }) => {
    const ok = runReleaseWithFakeBumpp(
      `release-explicit-${name.replaceAll(" ", "-")}`,
      (root, git) => {
        writeReleaseNotes(root, "0.2.0");
        git("add", ".");
        git("commit", "-qm", "prepare");
      },
      args,
    );
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.bumppArgs).toContain("0.2.0");
  });

  it("dry-run runs the release gates and changes no files, commits, tags, or remote refs", () => {
    const root = releaseIntegrationFixture("release-dry-run");
    const remote = join(temporary, "remote-dry-run.git");
    const git = initialiseGit(root);
    writeReleaseNotes(root, "0.8.0");
    git("add", ".");
    git("commit", "-qm", "docs: prepare 0.8.0 notes");
    git("init", "-q", "--bare", remote);
    git("remote", "add", "origin", remote);
    git("push", "-qu", "origin", "main");

    const beforeHead = git("rev-parse", "HEAD");
    const beforePackage = readFileSync(join(root, "package.json"), "utf8");
    const beforeHistory = readFileSync(join(root, "docs", "compatibility-history.md"), "utf8");
    const beforeStatus = git("status", "--porcelain");

    const result = spawnSync("bash", [join(root, "scripts", "release.sh"), "--dry-run"], {
      cwd: root,
      env: {
        ...process.env,
        PATH: `${join(repository, "node_modules", ".bin")}:${process.env.PATH}`,
      },
      encoding: "utf8",
    });
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain("Dry run: 0.7.0 -> 0.8.0");
    expect(result.stdout).toContain("compatibility group");
    expect(result.stdout).toContain("tag: v0.8.0");
    expect(result.stdout).toContain("push: yes");

    expect(git("rev-parse", "HEAD")).toBe(beforeHead);
    expect(readFileSync(join(root, "package.json"), "utf8")).toBe(beforePackage);
    expect(readFileSync(join(root, "docs", "compatibility-history.md"), "utf8")).toBe(
      beforeHistory,
    );
    expect(git("tag", "-l")).toBe("");
    expect(git("status", "--porcelain")).toBe(beforeStatus);
    expect(git("--git-dir", remote, "rev-parse", "refs/heads/main")).toBe(beforeHead);
  });

  it.each([
    { name: "missing draft", prepare: () => {} },
    {
      name: "Chinese draft only",
      prepare: (root: string, git: (...args: string[]) => string) => {
        writeReleaseNotes(root, "0.2.0", ["zh"]);
        git("add", ".");
        git("commit", "-qm", "prepare");
      },
    },
    {
      name: "uncommitted draft",
      prepare: (root: string) => {
        writeReleaseNotes(root, "0.2.0");
      },
    },
    {
      name: "multiple drafts",
      prepare: (root: string, git: (...args: string[]) => string) => {
        writeReleaseNotes(root, "0.2.0");
        writeReleaseNotes(root, "0.3.0");
        git("add", ".");
        git("commit", "-qm", "prepare");
      },
    },
  ])("refuses to run bumpp with an invalid draft ($name)", ({ name, prepare }) => {
    const result = runReleaseWithFakeBumpp(
      `release-invalid-${name.replaceAll(" ", "-")}`,
      prepare,
      ["--no-push"],
    );
    expect(result.status).not.toBe(0);
    expect(result.bumppArgs).toBe("");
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
