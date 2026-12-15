import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { load } from "js-yaml";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { setRuntimeSettings } from "../runner/config/runtime.ts";
import { startWeb, stopWeb } from "../runner/container/index.ts";
import { behaviorScenario, behaviorScenarios } from "../runner/scenario/index.ts";
import type { PlaygroundConfig } from "../runner/types.ts";
import { prepareWorkers } from "../runner/worker/prepare.ts";
import { workerPaths } from "../runner/worker/worker.ts";
import { materializeWorkspace } from "../runner/worker/workspace.ts";
import { runtimeFixture } from "./runtime-fixture.ts";

vi.mock("../runner/container/index.ts", () => ({
  startWeb: vi.fn(async () => ({ url: "http://localhost", port: 8080 })),
  stopWeb: vi.fn(),
}));
vi.mock("../runner/worker/profile.ts", async (original) => ({
  ...(await original<typeof import("../runner/worker/profile.ts")>()),
  ensureWebProfile: vi.fn(),
  installPluginPackage: vi.fn(),
  cloneInstalledProfile: vi.fn(),
  packPlugin: vi.fn(() => "plugin.tgz"),
}));

let root: string;
let config: PlaygroundConfig;
beforeEach(() => {
  mkdirSync(".tmp", { recursive: true });
  root = mkdtempSync(resolve(".tmp/prepare-"));
  config = {
    runtime: runtimeFixture(root),
    providers: {
      test: {
        kind: "pi-ai",
        apiKey: "test-key",
        apiKeyEnv: "TEST_KEY",
        reasoning: "low",
        models: [{ id: "model" }],
      },
    },
    testModel: { provider: "test", model: "model", effort: "low" },
  };
  setRuntimeSettings(config.runtime);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("ready")),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  setRuntimeSettings(undefined);
  rmSync(root, { recursive: true, force: true });
});

function prepare(ids: string[], reset = false) {
  return prepareWorkers({
    variant: "adapted",
    environment: "base",
    scenarios: ids.map(behaviorScenario),
    config,
    reset,
  });
}

it("prepares each scenario in its own container and resets only the selected evidence", async () => {
  const cursor = "pstack-legacy-cursor-rule";
  const scope = "poteto-session-scope";
  const [{ worker: a }, { worker: b }] = await prepare([cursor, scope]);
  expect(a.containerName).not.toBe(b.containerName);
  expect(a.workspaceRoot).not.toBe(b.workspaceRoot);
  const rule = ".cursor/rules/pstack-models.mdc";
  expect(readFileSync(join(a.home, rule), "utf8")).toContain("cursor/legacy-model-a");
  expect(existsSync(join(b.home, rule))).toBe(false);
  expect(existsSync(join(a.workspaceRoot, rule))).toBe(false);
  const settings = join(b.home, "pstack/settings.json");
  expect(JSON.parse(readFileSync(settings, "utf8")).potetoDefault).toBe(false);
  writeFileSync(settings, '{"potetoDefault":true}');
  writeFileSync(join(b.workspaceRoot, "result.txt"), "previous");
  await expect(prepare([scope])).rejects.toThrow("--reset");
  await prepare([scope], true);
  expect(existsSync(join(b.workspaceRoot, "result.txt"))).toBe(false);
  expect(JSON.parse(readFileSync(settings, "utf8")).potetoDefault).toBe(false);
  expect(existsSync(join(a.home, rule))).toBe(true);
});

it("seeds the model, agent preset, team selection and checkpoint settings before use", async () => {
  const [{ worker: a }, { worker: b }] = await prepare([
    "agent-teams-session-scope",
    "poteto-checkpoint-reminder",
  ]);
  const patch = readFileSync(join(a.home, "cordis.patch.yml"), "utf8");
  expect(patch).not.toContain("test-key");
  expect(load(patch)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: "agent-default-model",
        config: { provider: "test", model: "model", reasoningEffort: "low" },
      }),
      { id: "workspace-controller", config: { documentsDirectory: "/dsh/documents" } },
      { id: "agent-preset-registry", config: { default: "standard" } },
      { id: "agent-team", config: { defaultEnabled: false } },
    ]),
  );
  expect(
    JSON.parse(readFileSync(join(b.home, "pstack/settings.json"), "utf8")).potetoCheckpoint,
  ).toEqual(behaviorScenario(b.id).settings?.potetoCheckpoint);
});

it("uses the default DSH workspace layout for preview and ui workers", async () => {
  for (const environment of ["preview", "ui"]) {
    const [{ worker }] = await prepareWorkers({
      variant: "adapted",
      environment,
      scenarios: [],
      config,
      reset: true,
    });
    expect(worker.containerWorkspace).toBe("/dsh/documents/deepseek-harness/default-workspace");
    const patch = load(readFileSync(join(worker.home, "cordis.patch.yml"), "utf8"));
    expect(patch).toEqual(
      expect.arrayContaining([
        { id: "workspace-controller", config: { documentsDirectory: "/dsh/documents" } },
      ]),
    );
  }
});

it("rejects invalid selections before preparing any worker", async () => {
  await expect(prepare([])).rejects.toThrow("--scenarios");
  await expect(prepare(["inline-video-playback"])).rejects.toThrow("does not run");
  expect(startWeb).not.toHaveBeenCalled();
});

it("stops earlier workers if a later start fails", async () => {
  vi.mocked(startWeb)
    .mockResolvedValueOnce({ url: "http://localhost", port: 8080 })
    .mockRejectedValueOnce(new Error("start failed"));
  await expect(prepare(["settings-close-save", "role-draft-close"])).rejects.toThrow(
    "start failed",
  );
  expect(stopWeb).toHaveBeenCalledWith(expect.objectContaining({ id: "settings-close-save" }));
});

it("deploys every declared fixture and keeps instructions outside the mounted workspace", () => {
  for (const scenario of behaviorScenarios) {
    const paths = workerPaths(scenario.id, "base", "native");
    mkdirSync(paths.home, { recursive: true });
    materializeWorkspace(paths, scenario.workspace);
    expect(scenario.steps.every((step) => step.trim())).toBe(true);
    expect(scenario.rubric.trim()).not.toBe("");
    expect(existsSync(join(paths.workspaceRoot, "assets/sample.mp4"))).toBe(
      scenario.id === "inline-video-playback",
    );
  }
});

it("prevents home overwrites, path escapes and spillover after partial deployment", async () => {
  const worker = workerPaths("bad", "base", "adapted");
  mkdirSync(worker.home, { recursive: true });
  const rule = ".cursor/rules/pstack-models.mdc";
  const source = "playground/scenarios/fixtures/pstack-models.mdc";
  expect(() =>
    materializeWorkspace(worker, {
      assets: { [rule]: { source, root: "home" }, missing: "not-found" },
    }),
  ).toThrow();
  expect(() =>
    materializeWorkspace(worker, { assets: { [rule]: { source, root: "home" } } }),
  ).toThrow(/EEXIST/);
  for (const path of ["../outside", "/absolute", "."]) {
    expect(() => materializeWorkspace(worker, { files: { [path]: "x" } })).toThrow(/escapes/);
    expect(() =>
      materializeWorkspace(worker, { assets: { [path]: { source, root: "home" } } }),
    ).toThrow(/escapes/);
    expect(() => materializeWorkspace(worker, { assets: { file: path } })).toThrow(/escapes/);
  }
  symlinkSync(root, join(worker.home, "linked"), "dir");
  expect(() =>
    materializeWorkspace(worker, { assets: { "linked/file": { source, root: "home" } } }),
  ).toThrow(/symlink/);
  const [{ worker: next }] = await prepare(["settings-close-save"]);
  expect(existsSync(join(next.home, rule))).toBe(false);
});
