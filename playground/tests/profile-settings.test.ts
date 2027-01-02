import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { Context } from "@deepseek-ai/cordis";
import { agentEvents, type Agent } from "@deepseek-ai/dsh-agent";
import TypertRegistry from "@deepseek-ai/dsh-typert-registry";
import { afterEach, expect, it, vi } from "vite-plus/test";
import PstackHomeService from "../../src/index.ts";
import { PotetoModeService } from "../../src/poteto-toggle.ts";
import { EMPTY_SETTINGS, readSettings, settingsFilePath } from "../../src/pstack/settings.ts";

afterEach(() => vi.unstubAllEnvs());

async function profile() {
  const ctx = new Context();
  const host = ctx.plugin(() => {});
  await host.await();
  const scope = host.ctx;
  const agents = new Map<string, Agent>();
  const tables = new Map<string, Map<string, unknown>>();
  scope.provide("agents", {
    list: () => [...agents.values()],
    get: (id: string) => agents.get(id),
  });
  scope.provide("skills", {
    get: async () => ({
      name: "poteto-mode",
      provider: "fixture",
      content: "Follow the workflow.",
    }),
  });
  scope.provide("sessionPersistence", { list: async () => [] });
  scope.provide("sessionProjections", { register: async () => ({}) });
  scope.provide("systemPrompt", { section: () => () => {}, context: () => () => {} });
  scope.provide("tools", {
    getRegistration: (name: string) => ({ name }),
    restrict: () => () => {},
  });
  scope.provide("storageDomain", {
    open: async () => ({
      table: (name: string) => {
        const table = tables.get(name) ?? new Map<string, unknown>();
        tables.set(name, table);
        return {
          get: (id: string) => table.get(id),
          put: async (id: string, value: unknown) => {
            table.set(id, value);
          },
          delete: async (id: string) => table.delete(id),
        };
      },
      close: async () => {},
    }),
  });
  try {
    await scope.plugin(TypertRegistry).await();
    await scope.plugin(PstackHomeService).await();
    await scope.plugin(PotetoModeService).await();
    const service = scope.get("pstackPotetoMode")!;
    return {
      service,
      dispose: () => host.dispose(),
      tables,
      create: async (id: string) => {
        const agent = {
          session: { id, header: { agentPreset: "ptc" } },
          ctx: { tools: { restrict: () => () => {} } },
        } as unknown as Agent;
        agents.set(id, agent);
        await agentEvents(scope, agent).serial("agent/created", { source: "startup" });
        return agent;
      },
    };
  } catch (error) {
    await host.dispose();
    throw error;
  }
}

it("shares one settings file across live profiles while retaining each session's saved settings", async () => {
  mkdirSync(".tmp", { recursive: true });
  const home = mkdtempSync(resolve(".tmp/profile-settings-"));
  vi.stubEnv("DSH_HOME", home);
  const web = await profile();
  try {
    const desktop = await profile();
    try {
      const existing = await desktop.create("existing");
      const checkpoint = { contextPercent: 65, triggerTurns: 5, repeatTurns: 3 };
      web.service.setDefault(true);
      web.service.setCheckpointSettings(checkpoint);
      web.service.setCheckpointPrompt("Keep the workflow.");
      web.service.setSubagentModelRestrictionDefault(true);

      expect(desktop.service.getDefault()).toEqual({ enabled: true });
      expect(desktop.service.getCheckpointSettings()).toEqual(checkpoint);
      expect(desktop.service.getCheckpointPrompt()).toEqual({ prompt: "Keep the workflow." });
      expect(desktop.service.getSubagentModelRestrictionDefault()).toEqual({ enabled: true });
      const created = await desktop.create("created-after-web-write");
      expect(desktop.service.status(created.session.id)).toEqual({ enabled: true });
      expect(await desktop.service.restrictsSubagentModels(created.session.id)).toBe(true);
      expect(desktop.tables.get("poteto_checkpoints")?.get(created.session.id)).toEqual(checkpoint);

      expect(desktop.service.status(existing.session.id)).toEqual({ enabled: false });
      expect(await desktop.service.restrictsSubagentModels(existing.session.id)).toBe(false);
      expect(desktop.tables.get("poteto_checkpoints")?.get(existing.session.id)).toEqual(
        EMPTY_SETTINGS.potetoCheckpoint,
      );

      desktop.service.setDefault(false);
      expect(web.service.getDefault()).toEqual({ enabled: false });
      expect(readSettings()).toEqual({
        potetoDefault: false,
        restrictSubagentModels: true,
        potetoCheckpoint: checkpoint,
        potetoCheckpointPrompt: "Keep the workflow.",
      });
      expect(desktop.service.status(created.session.id)).toEqual({ enabled: true });
      const next = await web.create("created-after-desktop-write");
      expect(web.service.status(next.session.id)).toEqual({ enabled: false });
      expect(await web.service.restrictsSubagentModels(next.session.id)).toBe(true);
    } finally {
      await desktop.dispose();
    }
  } finally {
    await web.dispose();
    rmSync(home, { recursive: true, force: true });
  }
});

it("rejects startup when the global settings file is unreadable", async () => {
  mkdirSync(".tmp", { recursive: true });
  const home = mkdtempSync(resolve(".tmp/profile-settings-"));
  vi.stubEnv("DSH_HOME", home);
  try {
    mkdirSync(settingsFilePath(), { recursive: true });
    await expect(profile()).rejects.toThrow();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

it("reports unreadable defaults without replacing saved session settings", async () => {
  mkdirSync(".tmp", { recursive: true });
  const home = mkdtempSync(resolve(".tmp/profile-settings-"));
  vi.stubEnv("DSH_HOME", home);
  const current = await profile();
  try {
    const existing = await current.create("existing");
    mkdirSync(settingsFilePath(), { recursive: true });

    expect(() => current.service.getDefault()).toThrow();
    expect(() => current.service.getCheckpointSettings()).toThrow();
    expect(() => current.service.getSubagentModelRestrictionDefault()).toThrow();
    await expect(current.create("requires-defaults")).rejects.toThrow();

    expect(current.service.status(existing.session.id)).toEqual({ enabled: false });
    expect(await current.service.restrictsSubagentModels(existing.session.id)).toBe(false);
    expect(current.tables.get("poteto_checkpoints")?.get(existing.session.id)).toEqual(
      EMPTY_SETTINGS.potetoCheckpoint,
    );
  } finally {
    await current.dispose();
    rmSync(home, { recursive: true, force: true });
  }
});
