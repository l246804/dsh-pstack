import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { load } from "js-yaml";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { setRuntimeSettings } from "../runner/config/runtime.ts";
import { loadProviderPlan } from "../runner/config/provider.ts";
import { docker } from "../runner/container/docker-command.ts";
import { startWeb, stopWeb, webWorkersToStop } from "../runner/container/index.ts";
import { behaviorScenario, behaviorScenarios } from "../runner/scenario/index.ts";
import type { PlaygroundConfig } from "../runner/types.ts";
import { prepareWorkers } from "../runner/worker/prepare.ts";
import { writeHomePatch } from "../runner/worker/home.ts";
import {
  ensureWebProfile,
  packPlugin,
  profileDirectory,
  profilePatchFile,
} from "../runner/worker/profile.ts";
import { listWorkers, workerPaths } from "../runner/worker/worker.ts";
import { materializeWorkspace } from "../runner/worker/workspace.ts";
import { runtimeFixture } from "./runtime-fixture.ts";

vi.mock("../runner/container/docker-command.ts", () => ({
  docker: vi.fn(() => ({ status: 0, out: "", err: "" })),
}));
vi.mock("../runner/container/index.ts", async (original) => ({
  ...(await original<typeof import("../runner/container/index.ts")>()),
  startWeb: vi.fn(async () => ({ url: "http://localhost", port: 8080 })),
  stopWeb: vi.fn(),
}));
vi.mock("../runner/worker/profile.ts", async (original) => ({
  ...(await original<typeof import("../runner/worker/profile.ts")>()),
  ensureWebProfile: vi.fn(),
  installPluginPackage: vi.fn(),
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
  vi.mocked(ensureWebProfile).mockImplementation((worker) => {
    mkdirSync(profileDirectory(worker), { recursive: true });
    writeFileSync(profilePatchFile(worker), "[]");
  });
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

function interruptedWorker() {
  const worker = workerPaths("settings-tab-panels", "base", "adapted");
  mkdirSync(worker.root, { recursive: true });
  mkdirSync(worker.home, { recursive: true });
  writeFileSync(worker.logFile, "previous");
  return worker;
}

it("finds and stops an interrupted worker before resetting its files without a URL", async () => {
  const worker = interruptedWorker();
  mkdirSync(workerPaths("package", "base", "adapted").root, { recursive: true });
  expect(listWorkers({ variant: "adapted", environmentId: "base" })).toEqual([worker]);
  vi.mocked(docker).mockReturnValueOnce({ status: 0, out: `${worker.containerName}\n`, err: "" });
  vi.mocked(stopWeb).mockImplementationOnce(() => {
    expect(readFileSync(worker.logFile, "utf8")).toBe("previous");
  });
  await prepare([worker.id], true);
  expect(stopWeb).toHaveBeenCalledExactlyOnceWith(worker);
  expect(existsSync(worker.logFile)).toBe(false);
});

it("preserves evidence when Docker cannot confirm which workers need stopping", async () => {
  const worker = interruptedWorker();
  vi.mocked(docker).mockReturnValueOnce({ status: 1, out: "", err: "daemon unavailable" });
  await expect(prepare([worker.id], true)).rejects.toThrow("daemon unavailable");
  expect(readFileSync(worker.logFile, "utf8")).toBe("previous");
  expect(startWeb).not.toHaveBeenCalled();
});

it("does not stop the same scenario or manual worker in another worktree", () => {
  const local = [
    workerPaths("settings-tab-panels", "base", "adapted"),
    workerPaths("w0", "ui", "adapted"),
  ];
  setRuntimeSettings(runtimeFixture(join(root, "other")));
  const other = local.map(({ id, environmentId, variant }) =>
    workerPaths(id, environmentId, variant),
  );
  vi.mocked(docker).mockReturnValueOnce({
    status: 0,
    out: other.map((worker) => worker.containerName).join("\n"),
    err: "",
  });
  expect(webWorkersToStop(local)).toEqual([]);
});

it("isolates scenario permissions, profile files and installation paths within a batch", async () => {
  const storeFile = join(root, "store-file");
  writeFileSync(storeFile, "installed");
  vi.mocked(ensureWebProfile).mockImplementationOnce((source) => {
    mkdirSync(profileDirectory(source), { recursive: true });
    writeFileSync(profilePatchFile(source), "[]");
    linkSync(storeFile, join(profileDirectory(source), "plugin.js"));
  });
  const setup = behaviorScenario("setup-pstack-write");
  const normal = behaviorScenario("poteto-session-scope");
  const jobs = await prepare([setup.id, normal.id]);
  expect(listWorkers()).toHaveLength(2);
  for (const { worker } of jobs) {
    const sandbox = worker.id === setup.id ? "danger-full-access" : "workspace-write";
    for (const file of [join(worker.home, "cordis.patch.yml"), profilePatchFile(worker)]) {
      const patch = readFileSync(file, "utf8");
      expect(load(patch)).toContainEqual(
        expect.objectContaining({
          id: "permission",
          config: {
            defaultPreset: "unattended",
            presets: { unattended: { sandbox, approval: "never" } },
          },
        }),
      );
      expect(load(patch)).toContainEqual(
        expect.objectContaining({
          id: "approval",
          config: { policy: "never" },
        }),
      );
      for (const hint of [
        setup.id,
        normal.id,
        setup.rubric,
        ...setup.steps,
        "additionalWritableRoots",
        "pstack/models.json",
      ]) {
        expect(patch).not.toContain(hint);
      }
    }
    const paths = [
      worker.containerName,
      worker.home,
      worker.isolatedRoot,
      vi.mocked(packPlugin).mock.calls[0][0],
    ];
    for (const id of [setup.id, normal.id]) expect(paths.join("\n")).not.toContain(id);
    expect(statSync(join(profileDirectory(worker), "plugin.js")).nlink).toBe(1);
  }
  expect(statSync(storeFile).nlink).toBe(1);
});

it("packs once per batch without sharing a destination across parallel batches", async () => {
  await Promise.all([
    prepare(["poteto-session-scope", "settings-tab-panels"]),
    prepare(["agent-teams-session-scope"]),
  ]);
  const destinations = vi.mocked(packPlugin).mock.calls.map(([destination]) => destination);
  expect(destinations).toHaveLength(2);
  expect(new Set(destinations).size).toBe(2);
});

it("reserves the entire batch before installing the first profile", async () => {
  const shared = "settings-tab-panels";
  const other = "agent-teams-session-scope";
  let overlap: Promise<unknown> | undefined;
  vi.mocked(ensureWebProfile).mockImplementationOnce((source) => {
    overlap = expect(prepare([other, shared])).rejects.toThrow(/settings-tab-panels.*busy/);
    mkdirSync(profileDirectory(source), { recursive: true });
    writeFileSync(profilePatchFile(source), "[]");
  });
  await prepare(["poteto-session-scope", shared]);
  await overlap;
  expect(startWeb).toHaveBeenCalledTimes(2);
  expect(existsSync(workerPaths(other, "base", "adapted").root)).toBe(false);
  await prepare([other]);
});

it("rejects resets during startup and releases the worker after a failed launch", async () => {
  const id = "settings-tab-panels";
  const launch = Promise.withResolvers<Awaited<ReturnType<typeof startWeb>>>();
  vi.mocked(startWeb).mockReturnValueOnce(launch.promise);
  const first = prepare([id]);
  await expect(prepare([id], true)).rejects.toThrow(/settings-tab-panels.*busy/);
  launch.reject(new Error("start failed"));
  await expect(first).rejects.toThrow("start failed");
  await prepare([id], true);
  expect(startWeb).toHaveBeenCalledTimes(2);
});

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
    const patch = load(readFileSync(join(worker.home, "cordis.patch.yml"), "utf8")) as Array<{
      id?: string;
    }>;
    expect(patch).toEqual(
      expect.arrayContaining([
        { id: "workspace-controller", config: { documentsDirectory: "/dsh/documents" } },
      ]),
    );
    const ids = patch.map((entry) => entry.id);
    expect(ids).not.toContain("approval");
    expect(ids).not.toContain("permission");
    const profile = load(readFileSync(profilePatchFile(worker), "utf8")) as Array<{
      id?: string;
    }>;
    const profileIds = profile.map((entry) => entry.id);
    expect(profileIds).not.toContain("approval");
    expect(profileIds).not.toContain("permission");
  }
});

it("drops stale provider rows when rewriting a retained profile patch", () => {
  const worker = workerPaths("w0", "preview", "adapted");
  mkdirSync(profileDirectory(worker), { recursive: true });
  writeFileSync(
    profilePatchFile(worker),
    JSON.stringify([
      { id: "llm-deepseek", name: "@deepseek-ai/dsh-llm-deepseek-api-key", config: { old: 1 } },
      { id: "llm-pi-ai", name: "@deepseek-ai/dsh-llm-pi-ai", config: { old: 1 } },
      { id: "approval", name: "@deepseek-ai/dsh-user-approval", config: { old: 1 } },
      { id: "permission", name: "@deepseek-ai/dsh-permission-presets", config: { old: 1 } },
      { id: "unrelated", config: { keep: true } },
    ]),
  );
  writeHomePatch(worker, loadProviderPlan(config), "adapted", "host");
  const rows = load(readFileSync(profilePatchFile(worker), "utf8")) as Array<{
    id?: string;
    config?: Record<string, unknown>;
  }>;
  expect(rows.find((entry) => entry.id === "llm-deepseek")).toBeUndefined();
  expect(rows.find((entry) => entry.id === "llm-pi-ai")).toMatchObject({
    config: { providers: { test: { apiKeyEnv: "TEST_KEY" } } },
  });
  expect(rows.find((entry) => entry.id === "approval")).toBeUndefined();
  expect(rows.find((entry) => entry.id === "permission")).toBeUndefined();
  expect(rows.find((entry) => entry.id === "unrelated")).toEqual({
    id: "unrelated",
    config: { keep: true },
  });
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
  await expect(prepare(["poteto-session-scope", "agent-teams-session-scope"])).rejects.toThrow(
    "start failed",
  );
  expect(stopWeb).toHaveBeenCalledWith(expect.objectContaining({ id: "poteto-session-scope" }));
});

it("continues rollback and reports the launch failure alongside cleanup errors", async () => {
  const launchError = new Error("start failed");
  const stopError = new Error("stop failed");
  vi.mocked(startWeb)
    .mockResolvedValueOnce({ url: "http://localhost", port: 8080 })
    .mockResolvedValueOnce({ url: "http://localhost", port: 8081 })
    .mockRejectedValueOnce(launchError);
  vi.mocked(stopWeb).mockImplementationOnce(() => {
    throw stopError;
  });
  await expect(
    prepare(["poteto-session-scope", "agent-teams-session-scope", "settings-tab-panels"]),
  ).rejects.toMatchObject({
    message: expect.stringMatching(/start failed.*poteto-session-scope.*stop failed/s),
    errors: [launchError, stopError],
  });
  expect(vi.mocked(stopWeb).mock.calls.map(([worker]) => worker.id)).toEqual([
    "poteto-session-scope",
    "agent-teams-session-scope",
  ]);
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
  const [{ worker: next }] = await prepare(["poteto-session-scope"]);
  expect(existsSync(join(next.home, rule))).toBe(false);
});
