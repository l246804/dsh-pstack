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
import { afterAll, describe, expect, it } from "vite-plus/test";
import { resolveVersionCommit, versionAt } from "../scripts/lib/upstream.ts";

const repository = process.cwd();
mkdirSync(join(repository, ".tmp"), { recursive: true });
const temporary = mkdtempSync(join(repository, ".tmp", "native-fetch-"));
afterAll(() => rmSync(temporary, { recursive: true, force: true }));

describe("upstream pin", () => {
  it("updates and restores published commits and reuses an unchanged pin offline", () => {
    const root = join(temporary, "fetch-upstream");
    const source = join(root, "source");
    const published = join(root, "published.git");
    const native = join(root, "native");
    const script = join(native, "scripts", "fetch-upstream.ts");
    const remote = "https://github.com/cursor/plugins.git";
    mkdirSync(join(source, "pstack"), { recursive: true });
    cpSync(join(repository, "native", "scripts"), join(native, "scripts"), { recursive: true });

    const git = (...args: string[]): string =>
      execFileSync("git", args, { cwd: source, encoding: "utf8" }).trim();
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Fixture");
    git("config", "user.email", "fixture@example.invalid");
    git("config", "core.hooksPath", "/dev/null");
    const commit = (version: string, content: string): string => {
      writeFileSync(join(source, "pstack", "plugin.json"), JSON.stringify({ version }));
      writeFileSync(join(source, "pstack", "content.txt"), content);
      git("add", ".");
      git("-c", "commit.gpgsign=false", "commit", "-qm", content);
      return git("rev-parse", "HEAD");
    };
    const first = commit("1.0.0", "first");
    const second = commit("1.0.0", "second");
    git("clone", "-q", "--bare", source, published);
    const unpushed = commit("1.1.0", "local only");

    const fetch = (...args: string[]): string =>
      execFileSync("vpx", [script, ...args], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          GIT_CONFIG_COUNT: "1",
          GIT_CONFIG_KEY_0: `url.${pathToFileURL(published).href}.insteadOf`,
          GIT_CONFIG_VALUE_0: remote,
        },
      });
    const lockFile = join(native, "upstream.lock.json");
    const upstream = join(native, "upstream");
    const upstreamContent = join(upstream, "content.txt");

    fetch("--latest");
    const firstLock = readFileSync(lockFile, "utf8");
    expect(JSON.parse(firstLock)).toEqual({
      pstackVersion: "1.0.0",
      commit: first,
      path: "pstack",
      source: remote,
    });
    expect(readFileSync(upstreamContent, "utf8")).toBe("first");
    expect(() => fetch("--version", "1.1.0", "--commit", unpushed)).toThrow();
    expect(readFileSync(lockFile, "utf8")).toBe(firstLock);
    expect(readFileSync(upstreamContent, "utf8")).toBe("first");

    fetch("--version", "1.0.0", "--commit", second);
    expect(readFileSync(upstreamContent, "utf8")).toBe("second");
    rmSync(upstream, { recursive: true });
    fetch();
    expect(readFileSync(upstreamContent, "utf8")).toBe("second");

    writeFileSync(lockFile, firstLock);
    fetch();
    expect(readFileSync(upstreamContent, "utf8")).toBe("first");
    renameSync(published, `${published}-offline`);
    expect(fetch()).toContain("nothing to fetch");
  });

  it("resolves the first publication and later bumps without selecting same-version edits", () => {
    const source = join(temporary, "version-boundaries");
    mkdirSync(source);
    const git = (...args: string[]): string =>
      execFileSync("git", args, { cwd: source, encoding: "utf8" }).trim();
    git("init", "-q");
    git("config", "user.name", "Fixture");
    git("config", "user.email", "fixture@example.invalid");
    git("config", "commit.gpgsign", "false");
    git("config", "core.hooksPath", "/dev/null");
    const commit = (): string => {
      git("add", ".");
      git("commit", "-qm", "fixture");
      return git("rev-parse", "HEAD");
    };
    writeFileSync(join(source, "README.md"), "Before plugin publication");
    const before = commit();
    mkdirSync(join(source, "pstack"));
    const manifest = "pstack/plugin.json";
    writeFileSync(join(source, manifest), '{"version":"1.0.0"}');
    const first = commit();
    writeFileSync(join(source, manifest), '{"version":"1.0.0","description":"updated"}');
    commit();
    writeFileSync(join(source, manifest), '{"version":"1.1.0"}');
    const next = commit();
    expect(versionAt(source, manifest, before)).toBeUndefined();
    expect(resolveVersionCommit(source, manifest, "1.0.0", "HEAD")).toBe(first);
    expect(resolveVersionCommit(source, manifest, "1.1.0", "HEAD")).toBe(next);
    expect(() => versionAt(source, manifest, "missing-ref")).toThrow(/git ls-tree/);
  });
});
