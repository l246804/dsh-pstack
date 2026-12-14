import { describe, expect, it, vi } from "vite-plus/test";

import type { Agent } from "@deepseek-ai/dsh-agent";
import type { Context } from "@deepseek-ai/cordis";
import type { SubagentProvider } from "@deepseek-ai/dsh-subagent";
import type { AssembleContext } from "@deepseek-ai/dsh-system-prompt";
import { readConfiguredRoles } from "../roles/role-store.ts";
import {
  apply,
  createPstackInterruptTool,
  createPstackSubagentTool,
  normalizeConfig,
  parseDelegationArgs,
  planDelegation,
  startChild,
  type DelegationArgs,
  type DelegationRuntime,
} from "../subagent.ts";

vi.mock("../roles/role-store.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../roles/role-store.ts")>()),
  readConfiguredRoles: vi.fn(),
}));

const parent = { id: "parent-1", session: { id: "parent-1" } } as unknown as Agent;
const spawn: SubagentProvider = {
  name: "spawn",
  capabilities: { agentOptions: true, agentPreset: true, depthLimit: true, outputSchema: true },
  inheritsParentContext: false,
  continuable: true,
};

function args(overrides: Partial<DelegationArgs> = {}): DelegationArgs {
  return {
    description: "Probe",
    prompt: "Do the probe",
    agent: "general",
    name: null,
    provider: null,
    model: null,
    reasoningEffort: null,
    ...overrides,
  };
}

function fakeRuntime(overrides: Partial<DelegationRuntime> = {}): DelegationRuntime {
  return {
    subagents: {
      startActivation: async () => ({ childId: "child-1", name: "agent-1" }),
      getProvider: () => spawn,
      resolveMaxDepth: (configured?: number | "provider-managed") =>
        configured === "provider-managed" ? undefined : (configured ?? 1),
      resolveName: async (_caller: unknown, name: string) => name,
      interrupt: () => {},
    },
    llm: { resolveCallConfig: async () => ({}) },
    potetoModeSkillPath: "/pkg/pstack/skills/poteto-mode/SKILL.md",
    roleFilePath: "/pstack/models.json",
    restrictsSubagentModels: async () => false,
    ...overrides,
  } as unknown as DelegationRuntime;
}

describe("normalizeConfig", () => {
  it("defaults to the spawn backend", () => {
    expect(normalizeConfig(undefined)).toEqual({ provider: "spawn" });
  });

  it("keeps provider and a non-negative maxDepth", () => {
    expect(normalizeConfig({ provider: "spawn", maxDepth: 2 })).toEqual({
      provider: "spawn",
      maxDepth: 2,
    });
    expect(normalizeConfig({ provider: "spawn", maxDepth: 0 })).toEqual({
      provider: "spawn",
      maxDepth: 0,
    });
  });

  it("accepts a provider-managed maxDepth like the native tool", () => {
    expect(normalizeConfig({ provider: "spawn", maxDepth: "provider-managed" })).toEqual({
      provider: "spawn",
      maxDepth: "provider-managed",
    });
  });

  it("rejects an empty provider or an invalid maxDepth", () => {
    expect(() => normalizeConfig({ provider: "" })).toThrow(/provider/);
    expect(() => normalizeConfig({ provider: "spawn", maxDepth: -1 })).toThrow(/maxDepth/);
    expect(() => normalizeConfig({ provider: "spawn", maxDepth: 1.5 })).toThrow(/maxDepth/);
    expect(() => normalizeConfig({ provider: "spawn", maxDepth: "auto" })).toThrow(/maxDepth/);
  });
});

describe("parseDelegationArgs", () => {
  it("requires prompt and description", () => {
    expect(() => parseDelegationArgs({})).toThrow(/prompt is required/);
    expect(() => parseDelegationArgs({ prompt: "do it" })).toThrow(/description is required/);
  });

  it("reads every optional field and the reasoning_effort param", () => {
    expect(
      parseDelegationArgs({
        description: "d",
        prompt: "p",
        agent_preset: "readonly",
        name: "scout",
        provider: "cpa",
        model: "m",
        reasoning_effort: "high",
      }),
    ).toEqual({
      description: "d",
      prompt: "p",
      agent: "readonly",
      name: "scout",
      provider: "cpa",
      model: "m",
      reasoningEffort: "high",
    });
  });

  it("requires provider and model together, and both for reasoning_effort", () => {
    expect(() => parseDelegationArgs({ description: "d", prompt: "p", provider: "cpa" })).toThrow(
      /provided together/,
    );
    expect(() =>
      parseDelegationArgs({ description: "d", prompt: "p", reasoning_effort: "high" }),
    ).toThrow(/requires provider and model/);
  });

  it("defaults the agent to general", () => {
    expect(parseDelegationArgs({ description: "d", prompt: "p" }).agent).toBe("general");
  });

  it("rejects an unknown agent preset", () => {
    expect(() =>
      parseDelegationArgs({ description: "d", prompt: "p", agent_preset: "nope" }),
    ).toThrow(/unknown agent preset/);
  });

  it("rejects a name outside the native child naming rule", () => {
    for (const name of ["Lead", "lead", "Bad_Name", "-start", "a".repeat(33)]) {
      expect(() => parseDelegationArgs({ description: "d", prompt: "p", name })).toThrow(
        /name must be/,
      );
    }
  });
});

describe("planDelegation", () => {
  it("maps a preset agent and injects the poteto-mode path", () => {
    const runtime = fakeRuntime();
    const plan = planDelegation(args({ agent: "poteto-agent", prompt: "work" }), runtime);
    expect(plan.agentPreset).toBe("poteto-agent");
    expect(plan.prompt).toContain(runtime.potetoModeSkillPath);
  });

  it("builds route agentOptions and labels the route", () => {
    const plan = planDelegation(
      args({ provider: "cpa", model: "model-a", reasoningEffort: "high" }),
      fakeRuntime(),
    );
    expect(plan.agentOptions).toEqual({
      provider: "cpa",
      model: "model-a",
      reasoningEffort: "high",
    });
  });
});

describe("startChild", () => {
  it("reads the current Host depth limit after preflighting the route", async () => {
    let hostLimit = 2;
    const specs: unknown[] = [];
    const calls: unknown[] = [];
    const runtime = fakeRuntime({
      subagents: {
        getProvider: () => spawn,
        resolveMaxDepth: (configured?: number) => configured ?? hostLimit,
        startActivation: async (spec: unknown) => {
          specs.push(spec);
          return { childId: "child-1", name: "agent-1" };
        },
      } as unknown as DelegationRuntime["subagents"],
      llm: {
        resolveCallConfig: async (request: unknown) => {
          calls.push(request);
          hostLimit = 0;
          return request as never;
        },
      } as unknown as DelegationRuntime["llm"],
    });
    const record = await startChild(
      parent,
      planDelegation(
        args({
          name: "scout",
          provider: "cpa",
          model: "m",
          reasoningEffort: "high",
        }),
        runtime,
      ),
      runtime,
      new AbortController().signal,
    );
    expect(calls[0]).toEqual({ provider: "cpa", model: "m", reasoningEffort: "high" });
    expect(specs[0]).toMatchObject({
      provider: "spawn",
      delivery: "parent",
      name: "scout",
      maxDepth: 0,
      agentOptions: { provider: "cpa", model: "m", reasoningEffort: "high" },
    });
    expect(record).toEqual({ kind: "activation", name: "agent-1" });
  });

  it("rejects a provider that lacks a required capability", async () => {
    const runtime = fakeRuntime({
      subagents: {
        getProvider: () => ({
          name: "spawn",
          capabilities: { agentOptions: false, agentPreset: false, depthLimit: false },
          inheritsParentContext: false,
        }),
        resolveMaxDepth: (configured?: number) => configured ?? 1,
      } as unknown as DelegationRuntime["subagents"],
    });
    await expect(
      startChild(
        parent,
        planDelegation(args({ provider: "cpa", model: "m" }), runtime),
        runtime,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/agentOptions/);
  });
});

describe("createPstackSubagentTool", () => {
  it("requires description and prompt and exposes reasoning_effort", () => {
    const parameters = createPstackSubagentTool(fakeRuntime()).parameters as {
      required: string[];
      properties: Record<string, unknown>;
    };
    expect(parameters.required).toEqual(["description", "prompt"]);
    expect(parameters.properties).toHaveProperty("reasoning_effort");
    expect(parameters.properties).not.toHaveProperty("reasoningEffort");
    expect(parameters.properties).not.toHaveProperty("maxDepth");
  });

  it("enforces the calling session's restriction on the current provider and model pair", async () => {
    const readRoles = vi.mocked(readConfiguredRoles);
    const restrictsSubagentModels = vi.fn(async () => true);
    const runtime = fakeRuntime({ restrictsSubagentModels });
    const startActivation = vi.spyOn(runtime.subagents, "startActivation");
    const resolveCallConfig = vi.spyOn(runtime.llm, "resolveCallConfig");
    const tool = createPstackSubagentTool(runtime);
    const signal = new AbortController().signal;
    const exec = { agent: parent, signal } as never;
    const inherited = { description: "Probe", prompt: "Do the probe" };
    const explicit = { ...inherited, provider: "cpa", model: "m", reasoning_effort: "high" };

    await tool.execute?.(inherited, exec);
    expect(restrictsSubagentModels).not.toHaveBeenCalled();
    expect(readRoles).not.toHaveBeenCalled();

    readRoles.mockReturnValue(
      new Map([
        [
          "arena runners",
          {
            key: "arena runners",
            routes: [
              { kind: "inherit", alias: "inherit-parent" },
              { kind: "route", provider: "other", model: "m" },
            ],
            issues: [],
          },
        ],
      ]),
    );
    await expect(tool.execute?.(explicit, exec)).rejects.toThrow(/not configured in pstack_roles/);
    expect(restrictsSubagentModels).toHaveBeenCalledWith(parent.session.id);
    expect(resolveCallConfig).not.toHaveBeenCalled();
    expect(startActivation).toHaveBeenCalledTimes(1);

    readRoles.mockReturnValue(
      new Map([
        [
          "bug-fix",
          {
            key: "bug-fix",
            routes: [{ kind: "route", provider: "cpa", model: "m", effort: "low" }],
            issues: [],
          },
        ],
      ]),
    );
    await tool.execute?.(explicit, exec);
    expect(readRoles).toHaveBeenLastCalledWith(runtime.roleFilePath);
    expect(resolveCallConfig).toHaveBeenCalledWith(
      { provider: "cpa", model: "m", reasoningEffort: "high" },
      signal,
    );
    expect(startActivation).toHaveBeenCalledTimes(2);
  });
});

describe("pstack interrupt tool", () => {
  const signal = new AbortController().signal;
  const exec = { agent: parent, signal } as never;

  it("resolves a name or Session id before interrupting under ancestor authority", async () => {
    const calls: unknown[] = [];
    const runtime = fakeRuntime({
      subagents: {
        resolveName: async (_caller: unknown, name: string) =>
          (name === "src-reader" ? "child-1" : name) as never,
        interrupt: (...callArgs: unknown[]) => {
          calls.push(callArgs);
        },
      } as unknown as DelegationRuntime["subagents"],
    });
    const byName = await createPstackInterruptTool(runtime).execute?.(
      { agent: "src-reader" },
      exec,
    );
    expect(byName).toEqual({ accepted: true });
    expect(calls[0]).toEqual(["child-1", { kind: "ancestor", agent: parent }]);
    const byId = await createPstackInterruptTool(runtime).execute?.({ agent: "session-9" }, exec);
    expect(byId).toEqual({ accepted: true });
    expect(calls[1]).toEqual(["session-9", { kind: "ancestor", agent: parent }]);
  });

  it("rejects an empty agent before touching the runtime", async () => {
    await expect(
      createPstackInterruptTool(fakeRuntime()).execute?.({ agent: " " }, exec),
    ).rejects.toThrow(/non-empty string/);
  });
});

describe("delegation depth policy", () => {
  it.each([
    [undefined, 1],
    [0, 0],
    [2, 2],
    ["provider-managed", undefined],
  ] as const)("dispatches the resolved limit for %s", async (maxDepth, expected) => {
    const runtime = fakeRuntime();
    const start = vi.spyOn(runtime.subagents, "startActivation");
    const plan = planDelegation(args(), runtime, { provider: "spawn", maxDepth });
    await startChild(parent, plan, runtime, new AbortController().signal);
    const spec = start.mock.calls[0]![0];
    if (expected === undefined) expect(spec).not.toHaveProperty("maxDepth");
    else expect(spec.maxDepth).toBe(expected);
  });

  function pluginContext() {
    const { subagents, llm } = fakeRuntime();
    const getProvider = vi.spyOn(subagents, "getProvider");
    const on = vi.fn<(name: string, listener: (provider: SubagentProvider) => void) => void>();
    const context = vi.fn<(entry: { text: (context: AssembleContext) => string }) => void>();
    const ctx = {
      subagents,
      llm,
      on,
      tools: { register: vi.fn() },
      systemPrompt: { context, getContextOrder: () => 1 },
    } as unknown as Context;
    return { ctx, getProvider, on, context };
  }

  const atDepth = (delegationDepth: number) => ({
    agent: { options: {}, session: { header: { delegationDepth } } } as unknown as Agent,
  });

  it("warns at the cap only while the configured provider is registered", () => {
    const { ctx, getProvider, context } = pluginContext();
    getProvider.mockReturnValue(undefined);
    apply(ctx, { provider: "spawn", maxDepth: 2 });
    const { text } = context.mock.calls[0]![0];
    expect(text(atDepth(2))).toBe("");
    getProvider.mockReturnValue(spawn);
    expect(text({})).toBe("");
    expect(text(atDepth(1))).toBe("");
    expect(text(atDepth(2))).toContain("Do not call `pstack_subagent` at this depth");
    expect(text(atDepth(3))).toContain("current 3, maximum 2");
    getProvider.mockReturnValue(undefined);
    expect(text(atDepth(2))).toBe("");
  });

  const unsupported = { ...spawn, capabilities: { ...spawn.capabilities, depthLimit: false } };

  it("requires depth support at load and on late registration of the configured provider", () => {
    const initial = pluginContext();
    initial.getProvider.mockReturnValue(unsupported);
    expect(() => apply(initial.ctx, { provider: "spawn", maxDepth: 0 })).toThrow(/depthLimit/);

    const late = pluginContext();
    late.getProvider.mockReturnValue(undefined);
    apply(late.ctx, { provider: "spawn" });
    const [event, added] = late.on.mock.calls[0]!;
    expect(event).toBe("subagent/provider-added");
    expect(() => added({ ...unsupported, name: "other" })).not.toThrow();
    expect(() => added(unsupported)).toThrow(/depthLimit/);
  });

  it("leaves provider-managed depth to a backend without depth support", () => {
    const { ctx, getProvider, context } = pluginContext();
    getProvider.mockReturnValue(unsupported);
    apply(ctx, { provider: "spawn", maxDepth: "provider-managed" });
    expect(context.mock.calls[0]![0].text(atDepth(3))).toBe("");
  });
});
