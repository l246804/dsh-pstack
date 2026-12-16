import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

import { parseConfig } from "../runner/config/config.ts";
import { fromHost } from "../runner/config/config-host.ts";
import { loadProviderPlan } from "../runner/config/provider.ts";
import {
  gapCoverageProblems,
  type CoverageGap,
  type GapCoverageScenario,
} from "../scripts/lib/coverage.ts";
import {
  expectedGapLock,
  gapLockProblems,
  type GapLock,
  type LockedGap,
} from "../scripts/lib/gap-lock.ts";
import { environments, scenariosById } from "../runner/scenario/index.ts";
import { scenarioDefinitionProblems } from "../runner/scenario/registry.ts";
import { isValidScenarioId } from "../runner/scenario/id.ts";
import { environmentMatrix } from "../runner/scenario/environments.ts";

function gaps(): CoverageGap[] {
  const text = readFileSync(new URL("../../native/gaps.json", import.meta.url), "utf8");
  return (JSON.parse(text) as { gaps: CoverageGap[] }).gaps;
}

function gapLock(): GapLock {
  const text = readFileSync(new URL("../scenarios/gap-lock.json", import.meta.url), "utf8");
  return JSON.parse(text) as GapLock;
}

function scenarios(): GapCoverageScenario[] {
  return [...scenariosById.values()].map((scenario) => ({
    id: scenario.id,
    kind: scenario.kind,
    capability: scenario.capability,
    gap: scenario.gap,
    variants: scenario.variants,
  }));
}

function config(provider = "provider-a", model = "model-a", effort = "low") {
  return {
    testModel: { provider, model, effort },
    runtime: {
      networkMode: "host",
      workerPortBase: 8080,
      workspaceRoot: "playground/.workspace",
      workersDir: "playground/.workers",
      dockerBin: "docker",
      dshBin: "dsh",
      vpxBin: "vpx",
      pnpmBin: "pnpm",
    },
    providers: {
      "provider-a": {
        kind: "pi-ai",
        apiKey: "secret-a",
        apiKeyEnv: "PROVIDER_A_KEY",
        reasoning: "low",
        models: [{ id: "model-a", reasoningEfforts: { low: "low", high: "high" } }],
      },
      "provider-b": {
        kind: "pi-ai",
        apiKey: "secret-b",
        apiKeyEnv: "PROVIDER_B_KEY",
        reasoning: "low",
        models: [{ id: "model-b", reasoningEfforts: { medium: "medium" } }],
      },
    },
  };
}

describe("playground configuration", () => {
  it.each([
    ["provider-a", "model-a", "high"],
    ["provider-b", "model-b", "medium"],
  ])("selects an allowed target %s/%s[%s]", (provider, model, effort) => {
    expect(loadProviderPlan(parseConfig(config(provider, model, effort))).main).toMatchObject({
      provider,
      model,
      effort,
    });
  });

  it.each([
    ["unknown-provider", "model-a", "low"],
    ["provider-a", "unknown-model", "low"],
    ["provider-b", "model-b", "low"],
  ])("rejects a target outside the allowance %s/%s[%s]", (provider, model, effort) => {
    expect(() => loadProviderPlan(parseConfig(config(provider, model, effort)))).toThrow(
      /testModel/,
    );
  });

  it("accepts role model routes that resolve against the provider allowlist", () => {
    const parsed = parseConfig({
      ...config(),
      roleModels: {
        "bug-fix": { provider: "provider-a", model: "model-a", effort: "low" },
      },
    });
    expect(parsed.roleModels?.["bug-fix"]).toEqual({
      provider: "provider-a",
      model: "model-a",
      effort: "low",
    });
  });

  it("accepts DeepSeek API-key and account provider kinds up to the max tier", () => {
    expect(() =>
      loadProviderPlan(
        parseConfig({
          ...config(),
          testModel: { provider: "deepseek-official", model: "deepseek-flash", effort: "max" },
          providers: {
            "deepseek-official": {
              kind: "deepseek-api-key",
              apiKey: "secret",
              apiKeyEnv: "DEEPSEEK_API_KEY",
              models: [{ id: "deepseek-flash", inputModalities: ["text", "image"] }],
            },
          },
        }),
      ),
    ).not.toThrow();
    expect(() =>
      loadProviderPlan(
        parseConfig({
          ...config(),
          copyCredentials: true,
          testModel: { provider: "deepseek-account", model: "deepseek-flash", effort: "max" },
          providers: { "deepseek-account": { kind: "deepseek-account", modelOverrides: {} } },
        }),
      ),
    ).not.toThrow();
  });

  it("rejects a DeepSeek effort outside the four published tiers", () => {
    expect(() =>
      loadProviderPlan(
        parseConfig({
          ...config(),
          testModel: { provider: "deepseek-official", model: "deepseek-flash", effort: "medium" },
          providers: {
            "deepseek-official": {
              kind: "deepseek-api-key",
              apiKey: "secret",
              apiKeyEnv: "DEEPSEEK_API_KEY",
              models: [{ id: "deepseek-flash", inputModalities: ["text"] }],
            },
          },
        }),
      ),
    ).toThrow(/testModel/);
  });

  it("rejects DeepSeek catalog entries the runtime would refuse to load", () => {
    const withModel = (model: Record<string, unknown>): unknown => ({
      ...config(),
      testModel: { provider: "deepseek-official", model: "deepseek-flash", effort: "high" },
      providers: {
        "deepseek-official": {
          kind: "deepseek-api-key",
          apiKey: "secret",
          apiKeyEnv: "DEEPSEEK_API_KEY",
          models: [{ id: "deepseek-flash", ...model }],
        },
      },
    });
    expect(() => parseConfig(withModel({ inputModalities: [] }))).toThrow(/inputModalities/);
    expect(() => parseConfig(withModel({ inputModalities: ["text", "text"] }))).toThrow(
      /inputModalities/,
    );
    expect(() => parseConfig(withModel({ imageTargetBytes: 1024 }))).toThrow(/text-only/);
    expect(() =>
      parseConfig(withModel({ inputModalities: ["image"], imagePixelBudget: -1 })),
    ).toThrow(/imagePixelBudget/);
    expect(() =>
      parseConfig(withModel({ inputModalities: ["text", "image"], imageTargetBytes: 1.5 })),
    ).toThrow(/imageTargetBytes/);
  });
});

function tempPatch(content: unknown): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), "dsh-host-"));
  const file = join(dir, "cordis.patch.yml");
  writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`);
  return { dir, file };
}

describe("fromHost DeepSeek routes", () => {
  it.each([null, "invalid", { id: 42 }, { id: "llm-deepseek", config: [] }])(
    "reports malformed host patch rows with their file: %j",
    (row) => {
      const { dir, file } = tempPatch([row]);
      try {
        expect(() => fromHost({}, { file })).toThrow(`host patch has an invalid row: ${file}`);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );

  it("builds both DeepSeek providers from an empty host patch", () => {
    const { dir, file } = tempPatch([]);
    try {
      const providers = fromHost(
        {
          "deepseek-official": { models: [{ id: "deepseek-flash" }], reasoning: "high" },
          "deepseek-account": { account: true },
        },
        { file },
      );
      expect(providers["deepseek-official"]).toEqual({
        kind: "deepseek-api-key",
        apiKey: "${DEEPSEEK_API_KEY}",
        apiKeyEnv: "DEEPSEEK_API_KEY",
        reasoning: "high",
      });
      expect(providers["deepseek-account"]).toEqual({ kind: "deepseek-account" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("filters custom DeepSeek models by id and keeps inputModalities", () => {
    const { dir, file } = tempPatch([
      {
        id: "llm-deepseek",
        config: {
          apiKeyEnv: "MY_DEEPSEEK_KEY",
          reasoningEffort: "max",
          models: [
            {
              id: "deepseek-flash",
              name: "Flash",
              contextWindow: 1048576,
              inputModalities: ["text", "image"],
            },
            { id: "custom-model", inputModalities: ["text"] },
          ],
        },
      },
    ]);
    try {
      const providers = fromHost(
        { "deepseek-official": { models: [{ id: "deepseek-flash" }] } },
        { file },
      );
      expect(providers["deepseek-official"]).toEqual({
        kind: "deepseek-api-key",
        apiKey: "${MY_DEEPSEEK_KEY}",
        apiKeyEnv: "MY_DEEPSEEK_KEY",
        reasoning: "max",
        models: [
          {
            id: "deepseek-flash",
            name: "Flash",
            contextWindow: 1048576,
            inputModalities: ["text", "image"],
          },
        ],
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects an account row that still configures models", () => {
    const { dir, file } = tempPatch([
      { id: "llm-deepseek-account", config: { models: [{ id: "deepseek-flash" }] } },
    ]);
    try {
      expect(() => fromHost({ "deepseek-account": { account: true } }, { file })).toThrow(
        /modelOverrides/,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("resolves apiKeyEnv from prefixed Vite loadEnv values", () => {
    const { dir, file } = tempPatch([
      {
        id: "llm-pi-ai",
        config: {
          providers: {
            "host-pi": {
              apiKeyEnv: "HOST_PI_KEY",
              reasoning: "low",
              models: [{ id: "pi-model", reasoningEfforts: { low: "low" } }],
            },
          },
        },
      },
      { id: "llm-deepseek", config: { apiKeyEnv: "HOST_DS_KEY" } },
    ]);
    try {
      const providers = fromHost(
        {
          "host-pi": { models: [{ id: "pi-model", efforts: ["low"] }], reasoning: "low" },
          "deepseek-official": { models: [{ id: "deepseek-flash" }], reasoning: "high" },
        },
        {
          file,
          env: {
            PLAYGROUND_HOST_PI_KEY: "pi-secret",
            PLAYGROUND_HOST_DS_KEY: "ds-secret",
          },
        },
      );
      expect(providers["host-pi"]).toMatchObject({ apiKey: "pi-secret", apiKeyEnv: "HOST_PI_KEY" });
      expect(providers["deepseek-official"]).toMatchObject({
        apiKey: "ds-secret",
        apiKeyEnv: "HOST_DS_KEY",
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects per-model efforts, which a DeepSeek route does not read", () => {
    const { dir, file } = tempPatch([]);
    try {
      expect(() =>
        fromHost(
          { "deepseek-official": { models: [{ id: "deepseek-flash", efforts: ["low"] }] } },
          { file },
        ),
      ).toThrow(/provider-level reasoning/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("playground environments", () => {
  it("rejects an unknown environment id before a batch starts", () => {
    expect(() => environmentMatrix("bogus")).toThrow("unknown playground environment: bogus");
  });

  it("declares complete plugin environments instead of host inheritance", () => {
    for (const environment of environments) {
      expect(environment.id).not.toBe("");
      expect(new Set(environment.enabledPluginPackages).size).toBe(
        environment.enabledPluginPackages.length,
      );
    }
  });
});

describe("scenario ids", () => {
  it("accepts stable lower-case ids and rejects path segments", () => {
    expect(isValidScenarioId("subagent-model-routing")).toBe(true);
    expect(isValidScenarioId("regression2")).toBe(true);
    for (const id of ["", "Upper", "has/slash", "..", "two--hyphens", "-leading"]) {
      expect(isValidScenarioId(id), id).toBe(false);
    }
  });

  it("reports unknown environments or variants in a scenario", () => {
    const scenario = scenariosById.get("poteto-session-scope")!;
    expect(scenarioDefinitionProblems({ ...scenario, environments: ["rendr"] })).toEqual([
      'scenario poteto-session-scope names unknown environment "rendr"',
    ]);
    expect(
      scenarioDefinitionProblems({
        ...scenario,
        variants: ["native", "future" as never],
      }),
    ).toEqual(['scenario poteto-session-scope names unknown variant "future"']);
    expect(scenarioDefinitionProblems({ ...scenario, environments: ["base", "render"] })).toEqual(
      [],
    );
  });
});

describe("gapCoverageProblems", () => {
  const scenario = (
    id: string,
    kind?: string,
    gap?: string,
    variants?: readonly string[],
    capability?: string,
  ): GapCoverageScenario => ({ id, kind, gap, variants, capability });

  it("allows an empty gap list and empty scenarios", () => {
    expect(gapCoverageProblems([], [])).toEqual([]);
  });

  it("reports no problems for the real gaps and gap scenarios", () => {
    expect(gapCoverageProblems(scenarios(), gaps())).toEqual([]);
  });

  it("requires every confirmed gap to have a gap scenario", () => {
    expect(gapCoverageProblems([], [{ id: "gap-a", status: "confirmed" }])).toEqual([
      "confirmed gap gap-a has no gap scenario; add one under playground/scenarios or revert the status",
    ]);
  });

  it("rejects scenarios that point at a gap which is not confirmed", () => {
    expect(
      gapCoverageProblems(
        [scenario("probe-a", "gap", "gap-a", ["native", "adapted"], "gap-a")],
        [{ id: "gap-a", status: "proposed" }],
      ),
    ).toContain(
      "gap scenario probe-a references gap gap-a with status proposed; delete the scenario or restore the gap to confirmed",
    );
  });

  it("requires a gap scenario capability to be its gap id", () => {
    expect(
      gapCoverageProblems(
        [scenario("probe-a", "gap", "gap-a", ["native", "adapted"], "capability-a")],
        [{ id: "gap-a", status: "confirmed" }],
      ),
    ).toContain("gap scenario probe-a must use its gap id as capability (gap-a), not capability-a");
    expect(
      gapCoverageProblems(
        [scenario("probe-b", "gap", "gap-a", ["native", "adapted"])],
        [{ id: "gap-a", status: "confirmed" }],
      ),
    ).toContain("gap scenario probe-b must use its gap id as capability (gap-a), not none");
  });

  it("reports gap scenarios without a gap or with an unknown gap", () => {
    expect(
      gapCoverageProblems([scenario("probe-a", "gap")], [{ id: "gap-a", status: "confirmed" }]),
    ).toEqual(expect.arrayContaining(["gap scenario probe-a has no gap id"]));
    expect(
      gapCoverageProblems(
        [scenario("probe-a", "gap", "gap-x", ["native", "adapted"])],
        [{ id: "gap-a", status: "confirmed" }],
      ),
    ).toEqual(
      expect.arrayContaining([
        "gap scenario probe-a references unknown gap gap-x",
        "confirmed gap gap-a has no gap scenario; add one under playground/scenarios or revert the status",
      ]),
    );
  });

  it("requires a gap scenario to run in native and a regression to have no gap", () => {
    expect(
      gapCoverageProblems(
        [scenario("probe-a", "gap", "gap-a", ["native"], "gap-a")],
        [{ id: "gap-a", status: "confirmed" }],
      ),
    ).toEqual([]);
    expect(
      gapCoverageProblems(
        [scenario("probe-a", "gap", "gap-a", ["adapted"])],
        [{ id: "gap-a", status: "confirmed" }],
      ),
    ).toContain("gap scenario probe-a must run in native");
    expect(
      gapCoverageProblems(
        [scenario("probe-r", "regression", "gap-a")],
        [{ id: "gap-a", status: "confirmed" }],
      ),
    ).toContain("regression scenario probe-r must not declare a gap");
  });

  it("reports a scenario without a kind", () => {
    expect(gapCoverageProblems([scenario("probe-a")], [])).toContain(
      "scenario probe-a has no kind",
    );
  });
});

describe("gap lock", () => {
  const gap = (id: string, status = "confirmed", description = "a behavior"): LockedGap => ({
    id,
    status,
    description,
  });

  it("matches the committed lock to the current confirmed gaps", () => {
    expect(gapLockProblems(gaps(), gapLock())).toEqual([]);
  });

  it("reports a confirmed gap without a lock entry", () => {
    expect(gapLockProblems([gap("gap-a")], { gaps: {} })).toEqual([
      "confirmed gap gap-a has no gap-lock entry; review or add its scenario, then run vp run playground:gap-lock -- --write",
    ]);
  });

  it("reports a changed description", () => {
    const lock = expectedGapLock([gap("gap-a", "confirmed", "old text")]);
    expect(gapLockProblems([gap("gap-a", "confirmed", "new text")], lock)).toEqual([
      "gap gap-a changed; review its scenarios against the new description, then run vp run playground:gap-lock -- --write",
    ]);
  });

  it("reports orphaned and non-confirmed lock entries", () => {
    const lock = expectedGapLock([gap("gap-a")]);
    expect(gapLockProblems([], { gaps: { "gap-x": "digest" } })).toEqual([
      "gap-lock has an entry for unknown gap gap-x; remove it",
    ]);
    expect(gapLockProblems([gap("gap-a", "refuted")], lock)).toEqual([
      "gap-lock has an entry for non-confirmed gap gap-a (status refuted); remove its scenarios and rerun --write",
    ]);
  });
});
