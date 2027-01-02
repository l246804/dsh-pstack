import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Service } from "@deepseek-ai/cordis";
import type { Context } from "@deepseek-ai/cordis";
import type { Agent } from "@deepseek-ai/dsh-agent";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { PotetoModeService } from "../poteto-toggle.ts";

const DEFAULT_SKILL_PATH = new URL(
  "../../native/pstack/skills/poteto-mode/SKILL.md",
  import.meta.url,
).pathname;
const skillPath = { current: DEFAULT_SKILL_PATH };

vi.mock("../lib/paths.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/paths.ts")>()),
  get POTETO_MODE_SKILL_PATH() {
    return skillPath.current;
  },
}));

const REGISTRY_SKILL = {
  name: "poteto-mode",
  content: "# Poteto mode (registry copy)",
  resourceBase: { kind: "directory", path: "/skills/poteto-mode" },
};

const NATIVE_DENY = { deny: ["subagent", "subagent_fork", "list_subagent_models"] };

let restoreHome: () => void = () => {};

function harness(options: { skills?: unknown; toolsGet?: (name: string) => unknown } = {}) {
  const home = mkdtempSync(join(tmpdir(), "poteto-toggle-"));
  mkdirSync(join(home, "pstack"), { recursive: true });
  writeFileSync(join(home, "pstack", "settings.json"), JSON.stringify({ potetoDefault: true }));
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  restoreHome = () => {
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
  };

  const sections: Array<{ name: string; text: (input: { agent?: Agent }) => string }> = [];
  const listeners = new Map<string, Array<(payload: unknown) => unknown>>();
  const registry: Agent[] = [];
  const ctx = {
    effect: (callback: () => unknown) => callback(),
    on: (event: string, handler: (payload: unknown) => unknown) => {
      const handlers = listeners.get(event) ?? [];
      handlers.push(handler);
      listeners.set(event, handlers);
      return () => {};
    },
    storageDomain: {
      open: async () => {
        const tables = new Map<string, Map<string, unknown>>();
        return {
          table: (name: string) => {
            const rows = tables.get(name) ?? new Map<string, unknown>();
            tables.set(name, rows);
            return {
              get: (id: string) => rows.get(id),
              put: async (id: string, value: unknown) => {
                rows.set(id, value);
              },
              delete: async (id: string) => rows.delete(id),
            };
          },
          close: async () => {},
        };
      },
    },
    plugin: () => ({ await: async () => ({}) }),
    sessionProjections: { register: async () => {} },
    skills: {
      get: async () => options.skills,
    },
    agents: { list: () => registry },
    systemPrompt: {
      section: (definition: { name: string; text: (input: { agent?: Agent }) => string }) => {
        sections.push(definition);
        return () => {};
      },
      context: (definition: { name: string; text: (input: { agent?: Agent }) => string }) => {
        sections.push(definition);
        return () => {};
      },
    },
    get: () => undefined,
    reflect: { provide: () => {} },
    tools: {
      getRegistration: (...args: unknown[]) => {
        if (args.length < 2) return args[0] === "pstack_subagent" ? { name: args[0] } : undefined;
        return (options.toolsGet ?? (() => undefined))(args[0] as string);
      },
    },
  } as unknown as Context;
  return { ctx, sections, listeners, registry };
}

async function emit(
  listeners: Map<string, Array<(payload: unknown) => unknown>>,
  event: string,
  payload: unknown,
) {
  await Promise.all(listeners.get(event)!.map((handler) => handler(payload)));
}

async function start(ctx: Context): Promise<PotetoModeService> {
  const service = new PotetoModeService(ctx);
  await (service as unknown as Record<symbol, () => Promise<void>>)[Service.init]();
  return service;
}

function fakeAgent() {
  const restrictions: Array<unknown> = [];
  const lifts: number[] = [];
  const agent = {
    session: { id: "session-1", header: {} },
    ctx: {
      tools: {
        restrict: (filter: unknown) => {
          restrictions.push(filter);
          return () => lifts.push(1);
        },
      },
    },
  } as unknown as Agent;
  return { agent, restrictions, lifts };
}

afterEach(() => {
  restoreHome();
  skillPath.current = DEFAULT_SKILL_PATH;
});

describe("PotetoModeService startup without the pstack skills provider", () => {
  it("starts and injects the packaged poteto-mode skill", async () => {
    const { ctx, sections } = harness();
    await start(ctx);
    const workflow = sections.find((section) => section.name === "pstack:poteto-workflow");
    expect(workflow).toBeDefined();
    const text = workflow!.text({ agent: { session: { header: {} } } as Agent });
    expect(text).toContain("# Poteto mode");
    expect(text).toContain("resource root");
  });

  it("fails startup when the packaged skill file is missing too", async () => {
    skillPath.current = "/nonexistent/poteto-mode/SKILL.md";
    const { ctx } = harness();
    await expect(start(ctx)).rejects.toThrow(/poteto-mode/);
  });
});

describe("PotetoModeService native delegation restriction", () => {
  it("restricts native delegation tools while the pstack path exists", async () => {
    const { ctx, listeners } = harness({
      skills: REGISTRY_SKILL,
      toolsGet: (name) => (name === "pstack_subagent" ? { name } : undefined),
    });
    await start(ctx);
    const { agent, restrictions } = fakeAgent();
    await emit(listeners, "agent/created", { agent });
    expect(restrictions).toEqual([NATIVE_DENY]);
  });

  it("keeps native delegation tools when the session has no pstack_subagent", async () => {
    const { ctx, listeners } = harness({ skills: REGISTRY_SKILL });
    await start(ctx);
    const { agent, restrictions } = fakeAgent();
    await emit(listeners, "agent/created", { agent });
    expect(restrictions).toEqual([]);
  });

  it("applies the restriction when the pstack path appears later", async () => {
    let visible = false;
    const { ctx, listeners, registry } = harness({
      skills: REGISTRY_SKILL,
      toolsGet: (name) => (visible && name === "pstack_subagent" ? { name } : undefined),
    });
    await start(ctx);
    const { agent, restrictions } = fakeAgent();
    await emit(listeners, "agent/created", { agent });
    expect(restrictions).toEqual([]);
    registry.push(agent);
    visible = true;
    await emit(listeners, "tools/change", undefined);
    expect(restrictions).toEqual([NATIVE_DENY]);
  });

  it("lifts the restriction when the pstack path disappears", async () => {
    let visible = true;
    const { ctx, listeners, registry } = harness({
      skills: REGISTRY_SKILL,
      toolsGet: (name) => (visible && name === "pstack_subagent" ? { name } : undefined),
    });
    await start(ctx);
    const { agent, restrictions, lifts } = fakeAgent();
    registry.push(agent);
    await emit(listeners, "agent/created", { agent });
    expect(restrictions).toHaveLength(1);
    visible = false;
    await emit(listeners, "tools/change", undefined);
    expect(lifts).toHaveLength(1);
  });
});
