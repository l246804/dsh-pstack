import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, expect, it } from "vite-plus/test";

const repository = process.cwd();
mkdirSync(join(repository, ".tmp"), { recursive: true });
const root = mkdtempSync(join(repository, ".tmp", "native-fetch-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

it("updates to the latest published bump and restores the lock, including offline reuse", () => {
  const source = join(root, "source");
  const native = join(root, "native");
  const upstream = join(native, "upstream");
  const manifest = join(source, "pstack", "plugin.json");
  mkdirSync(join(source, "pstack"), { recursive: true });
  cpSync(join(repository, "native", "scripts"), join(native, "scripts"), { recursive: true });
  mkdirSync(join(root, "scripts/lib"), { recursive: true });
  cpSync(join(repository, "scripts/lib/cli.ts"), join(root, "scripts/lib/cli.ts"));

  const git = (...args: string[]): string =>
    execFileSync("git", args, {
      cwd: source,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "commit.gpgsign", "false");
  git("config", "core.hooksPath", "/dev/null");
  const commit = (version: string, content: string): string => {
    writeFileSync(manifest, JSON.stringify({ version, description: content }, null, 2));
    git("add", ".");
    git("commit", "-qm", content);
    return git("rev-parse", "HEAD");
  };
  const first = commit("1.0.0", "first");
  const bump = commit("1.1.0", "bump");
  commit("1.1.0", "same-version edit");
  const content = readFileSync(manifest, "utf8");
  writeFileSync(manifest, JSON.stringify(JSON.parse(content), null, 4));
  git("commit", "-qam", "format version line");
  git("checkout", "-qb", "unreleased");
  commit("1.2.0", "unreleased");

  const upstreamSource = "https://github.com/cursor/plugins.git";
  const fetch = (...args: string[]): string =>
    execFileSync("vpx", [join(native, "scripts", "fetch-upstream.ts"), ...args], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: `url.${pathToFileURL(source).href}.insteadOf`,
        GIT_CONFIG_VALUE_0: upstreamSource,
      },
    });
  const lockFile = join(native, "upstream.lock.json");
  const pin = { pstackVersion: "1.0.0", commit: first, path: "pstack", source: upstreamSource };
  fetch();
  const latestLock = readFileSync(lockFile, "utf8");
  expect(JSON.parse(latestLock)).toEqual({ ...pin, pstackVersion: "1.1.0", commit: bump });
  expect(JSON.parse(readFileSync(join(upstream, "plugin.json"), "utf8")).description).toBe("bump");
  rmSync(upstream, { recursive: true });
  fetch();
  expect(readFileSync(lockFile, "utf8")).toBe(latestLock);
  expect(JSON.parse(readFileSync(join(upstream, "plugin.json"), "utf8")).description).toBe("bump");

  writeFileSync(lockFile, JSON.stringify(pin));
  fetch("--", "--latest");
  expect(readFileSync(lockFile, "utf8")).toBe(latestLock);

  writeFileSync(lockFile, JSON.stringify(pin));
  fetch();
  expect(JSON.parse(readFileSync(join(upstream, "plugin.json"), "utf8")).description).toBe("first");
  renameSync(source, `${source}-offline`);
  fetch();
  expect(JSON.parse(readFileSync(join(upstream, "plugin.json"), "utf8")).description).toBe("first");
});
