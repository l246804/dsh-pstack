import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { REPOSITORY_ROOT } from "../runner/shared/paths.ts";
import type { BehaviorScenario } from "../runner/types.ts";
import type { WorkerPaths } from "../runner/worker/worker.ts";
import {
  clearPlacedHomeAssets,
  fixtureTarget,
  materializeWorkspace,
  parseScenarioAsset,
  type FixtureRoots,
} from "../runner/worker/workspace.ts";

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

function temporaryRoot(): string {
  mkdirSync(".tmp", { recursive: true });
  const directory = mkdtempSync(resolve(".tmp/workspace-fixtures-"));
  directories.push(directory);
  return directory;
}

function worker(root: string): WorkerPaths {
  return {
    root: join(root, "worker"),
    home: join(root, "worker", "home"),
    workspaceRoot: join(root, "isolated", "workspace"),
  } as WorkerPaths;
}

function roots(paths: WorkerPaths): FixtureRoots {
  return { workspace: join(paths.workspaceRoot, "scenario"), home: paths.home };
}

function scenario(id: string, overrides: Partial<BehaviorScenario["workspace"]> = {}) {
  return {
    id,
    workspace: { files: { "task.md": "work\n" }, ...overrides },
  } as unknown as BehaviorScenario;
}

describe("scenario fixture destinations", () => {
  it("defaults to the scenario workspace", () => {
    const paths = worker(temporaryRoot());
    expect(fixtureTarget(roots(paths), "assets/sample.mp4")).toBe(
      join(paths.workspaceRoot, "scenario", "assets", "sample.mp4"),
    );
  });

  it("places a home asset under the worker home", () => {
    const paths = worker(temporaryRoot());
    expect(fixtureTarget(roots(paths), ".cursor/rules/pstack-models.mdc", "home")).toBe(
      join(paths.home, ".cursor", "rules", "pstack-models.mdc"),
    );
  });

  it.each(["../escape.md", "nested/../../escape.md", "/absolute.md", "."])(
    "rejects a destination that leaves its root: %s",
    (destination) => {
      const paths = worker(temporaryRoot());
      expect(() => fixtureTarget(roots(paths), destination)).toThrow(/escapes|root/);
      expect(() => fixtureTarget(roots(paths), destination, "home")).toThrow(/escapes|root/);
    },
  );

  it("allows a destination segment that merely starts with dots", () => {
    const paths = worker(temporaryRoot());
    expect(fixtureTarget(roots(paths), "..foo/bar.md")).toBe(
      join(paths.workspaceRoot, "scenario", "..foo", "bar.md"),
    );
  });

  it("rejects an unknown asset root at parse time", () => {
    expect(() => parseScenarioAsset({ source: "a.md", root: "moon" as never })).toThrow(
      /unknown root/,
    );
  });

  it("normalizes a bare source and keeps an explicit root", () => {
    expect(parseScenarioAsset("playground/scenarios/fixtures/sample.mp4")).toEqual({
      source: "playground/scenarios/fixtures/sample.mp4",
      root: "workspace",
    });
    expect(parseScenarioAsset({ source: "a.mdc", root: "home" })).toEqual({
      source: "a.mdc",
      root: "home",
    });
    expect(() => parseScenarioAsset("  ")).toThrow(/no source/);
  });
});

describe("scenario workspace materialization", () => {
  it("writes inline files, workspace assets, and home assets", () => {
    const root = temporaryRoot();
    const paths = worker(root);
    const fixture = join(root, "fixture.mp4");
    writeFileSync(fixture, "video");
    const pathsRelative = relative(REPOSITORY_ROOT, fixture);
    const workspace = materializeWorkspace(
      paths,
      scenario("sample", {
        assets: {
          "assets/sample.mp4": pathsRelative,
          ".cursor/rules/pstack-models.mdc": { source: pathsRelative, root: "home" },
        },
      }),
    );

    expect(readFileSync(join(workspace, "task.md"), "utf8")).toBe("work\n");
    expect(readFileSync(join(workspace, "assets/sample.mp4"), "utf8")).toBe("video");
    expect(readFileSync(join(paths.home, ".cursor/rules/pstack-models.mdc"), "utf8")).toBe("video");
  });

  it("removes the previous scenario's home assets and their empty directories", () => {
    const root = temporaryRoot();
    const paths = worker(root);
    const fixture = join(root, "fixture.mdc");
    writeFileSync(fixture, "rules");
    const pathsRelative = relative(REPOSITORY_ROOT, fixture);

    materializeWorkspace(
      paths,
      scenario("first", {
        assets: { ".cursor/rules/pstack-models.mdc": { source: pathsRelative, root: "home" } },
      }),
    );
    materializeWorkspace(paths, scenario("second"));

    expect(existsSync(join(paths.home, ".cursor/rules/pstack-models.mdc"))).toBe(false);
    expect(existsSync(join(paths.home, ".cursor"))).toBe(false);
  });

  it("refuses to overwrite prepared worker state from a scenario asset", () => {
    const root = temporaryRoot();
    const paths = worker(root);
    const fixture = join(root, "settings.json");
    writeFileSync(fixture, "{}");
    const pathsRelative = relative(REPOSITORY_ROOT, fixture);
    mkdirSync(join(paths.home, "pstack"), { recursive: true });
    writeFileSync(join(paths.home, "pstack/settings.json"), "{}\n");

    expect(() =>
      materializeWorkspace(
        paths,
        scenario("collision", {
          assets: { "pstack/settings.json": { source: pathsRelative, root: "home" } },
        }),
      ),
    ).toThrow(/would overwrite prepared worker state/);
  });

  it("rejects a fixture source that escapes the repository", () => {
    const paths = worker(temporaryRoot());
    expect(() =>
      materializeWorkspace(paths, scenario("escape", { assets: { "a.md": "../outside.md" } })),
    ).toThrow(/escapes the repository/);
    expect(() =>
      materializeWorkspace(paths, scenario("absolute", { assets: { "a.md": "/etc/hostname" } })),
    ).toThrow(/escapes the repository/);
  });

  it("keeps a missing fixture source a scenario-definition error", () => {
    const paths = worker(temporaryRoot());
    expect(() =>
      materializeWorkspace(paths, scenario("missing", { assets: { "a.md": "no/such/file.md" } })),
    ).toThrow(/fixture is missing/);
  });

  it("clears a placed-asset list even when the home files are already gone", () => {
    const paths = worker(temporaryRoot());
    const fixtureRoots = roots(paths);
    mkdirSync(paths.root, { recursive: true });
    writeFileSync(
      join(paths.root, "placed-home-assets.json"),
      JSON.stringify([".cursor/rules/a.mdc"]),
    );
    expect(() => clearPlacedHomeAssets(paths, fixtureRoots)).not.toThrow();
    expect(existsSync(join(paths.root, "placed-home-assets.json"))).toBe(false);
  });
});
