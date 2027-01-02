import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Context } from "@deepseek-ai/cordis";
import { agentEvents, type Agent } from "@deepseek-ai/dsh-agent";
import type { CompactionId } from "@deepseek-ai/dsh-compaction/types";
import { createScope, scopeTarget } from "@deepseek-ai/dsh-scope";
import { SessionSeq, type SessionEvent } from "@deepseek-ai/dsh-session";
import SystemPrompt from "@deepseek-ai/dsh-system-prompt";
import type { SectionAdmissions } from "@deepseek-ai/dsh-system-prompt/src/projection.ts";
import TypertRegistry from "@deepseek-ai/dsh-typert-registry";
import PstackHomeService from "../../src/index.ts";
import ToolsService from "@deepseek-ai/dsh-tools";
import { NativeToolRegistry } from "@deepseek-ai/dsh-tool-registry-native";
import { PtcToolRegistry } from "@deepseek-ai/dsh-tool-registry-ptc";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import * as pstackSettings from "../../src/pstack/settings.ts";
import { PotetoModeService } from "../../src/poteto-toggle.ts";
import type { CheckpointState } from "../../src/poteto/checkpoint.ts";
import type { PotetoCheckpointSettings } from "../../src/poteto/checkpoint-settings.ts";
import { DEFAULT_POTETO_CHECKPOINT_PROMPT } from "../../src/poteto/checkpoint-prompt.ts";
import type { PotetoMaintenanceService } from "../../src/poteto/maintenance-service.ts";

afterEach(() => vi.unstubAllEnvs());

describe("Poteto service lifecycle", () => {
  it("toggles one workflow prompt and restores native tools across plugin reloads", async () => {
    mkdirSync(".tmp", { recursive: true });
    const home = mkdtempSync(join(".tmp", "poteto-lifecycle-"));
    vi.stubEnv("DSH_HOME", home);
    const ctx = new Context();
    const host = ctx.plugin(() => {});
    await host.await();
    const hostCtx = host.ctx;
    try {
      let committedSections: SectionAdmissions = {
        sections: [],
        complete: false,
        needsRebuild: false,
      };
      hostCtx.provide("sessionProjections", {
        register: async () => ({ stateOf: () => committedSections }),
      });
      await hostCtx.plugin(SystemPrompt, { includeHarnessIdentity: false }).await();
      await hostCtx.plugin(ToolsService).await();
      const native = new NativeToolRegistry();
      const tools = hostCtx.get("tools")!;
      let releaseRoot = tools.setRoot(native);
      const registerTool = (name: string) =>
        tools.register({
          name,
          description: "Lifecycle fixture",
          parameters: { type: "object", properties: {} },
          output: { schema: { type: "object" }, render: () => [] },
          execute: async () => ({}),
        });
      for (const name of ["subagent", "pstack_subagent", "list_subagent_models", "other"])
        registerTool(name);
      const agent = { session: { id: "lifecycle-session", header: {} } } as Agent;
      Object.assign(agent.session, { surface: { nodes: [] } });
      const scope = createScope(hostCtx, agent);
      await scope.ctx
        .inject(["tools"], (ctx) => {
          Object.assign(agent, { ctx });
        })
        .await();
      const child = { session: { id: "child-session", header: { origin: "subagent" } } } as Agent;
      const childScope = createScope(hostCtx, child);
      Object.assign(child, { ctx: childScope.ctx });
      let lastTurn = 30;
      const emitSessionEvent = (event: SessionEvent): void => {
        hostCtx.emit(
          scopeTarget(agent.session, agent.session),
          "session/event",
          agent.session,
          event,
        );
      };
      hostCtx.provide("tokenMeter", {
        contextPressure: () => ({ pressureTokens: 600, contextWindow: 1000 }),
      });
      hostCtx.provide("agents", {
        list: () => [agent],
        get: () => agent,
        turnBoundaryOf: () => ({ lastTurn }),
      });
      const skillContent = "# Poteto mode\n\nFollow every required step.";
      const skillRoot = "/fixture/skills/poteto-mode";
      hostCtx.provide("skills", {
        get: async () => ({
          name: "poteto-mode",
          provider: "fixture",
          resourceBase: { kind: "directory", path: skillRoot },
          content: skillContent,
        }),
      });
      hostCtx.provide("sessionPersistence", { list: async () => [] });
      const modes = new Map<string, { enabled: boolean }>([[agent.session.id, { enabled: true }]]);
      const checkpointSettings = new Map<string, PotetoCheckpointSettings>();
      const checkpointStates = new Map<string, CheckpointState>();
      const subagentModelRestrictions = new Map<string, boolean>();
      hostCtx.provide("storageDomain", {
        open: async () => ({
          table: (name: string) => {
            if (name === "poteto_modes") {
              return {
                get: (id: string) => modes.get(id),
                put: async (id: string, record: { enabled: boolean }) => modes.set(id, record),
              };
            }
            if (name === "poteto_checkpoints") {
              return {
                get: (id: string) => checkpointSettings.get(id),
                put: async (id: string, settings: PotetoCheckpointSettings) =>
                  checkpointSettings.set(id, settings),
              };
            }
            if (name === "restrict_subagent_models") {
              return {
                get: (id: string) => subagentModelRestrictions.get(id),
                put: async (id: string, enabled: boolean) =>
                  subagentModelRestrictions.set(id, enabled),
              };
            }
            return {
              get: (id: string) => checkpointStates.get(id),
              put: async (id: string, state: CheckpointState) => checkpointStates.set(id, state),
              delete: async (id: string) => checkpointStates.delete(id),
            };
          },
          close: async () => {},
        }),
      });
      const registry = hostCtx.plugin(TypertRegistry);
      await registry.await();
      await hostCtx.plugin(PstackHomeService).await();
      expect(hostCtx.get("typert")!.getPackage("dsh-pstack", "host")).toBeDefined();
      const visible = (): string[] =>
        ["subagent", "subagent_fork", "list_subagent_models", "other"].filter((name) =>
          agent.ctx.tools.get(name, agent),
        );
      const prompt = async (target = agent): Promise<string> => {
        const assembly = await hostCtx
          .get("systemPrompt")!
          .assemble({ agent: target, scope: target });
        return assembly.sections
          .map(({ text }) => text)
          .join("\n")
          .trim();
      };
      const replacementText = async (name: string) => {
        const assembly = await hostCtx
          .get("systemPrompt")!
          .assemble({ agent, scope: agent, session: agent.session });
        return assembly
          .systemUpdates(false)
          .flatMap(({ message }) =>
            (message.source.sections ?? []).flatMap((section) =>
              section.name === name && section.state === "active"
                ? [message.content[section.contentIndex]]
                : [],
            ),
          );
      };
      const reminderText = async (): Promise<string> => {
        const assembly = await hostCtx.get("systemPrompt")!.assemble({ agent, scope: agent });
        return assembly.contexts
          .filter(({ name }) => name === "pstack:poteto-checkpoint")
          .map(({ text }) => text)
          .join("");
      };
      const checkReminder = async (turn: number): Promise<boolean> => {
        lastTurn = turn;
        await agentEvents(hostCtx, agent).waterfall(
          "agent/pre-step",
          {
            turn,
            step: 1,
            messages: [],
            signal: new AbortController().signal,
            modelSelection: { provider: "fixture", model: "fixture" },
          },
          async () => ({ kind: "enter", messages: [] }),
        );
        return (await reminderText()).length > 0;
      };
      expect(visible()).toEqual(["subagent", "list_subagent_models", "other"]);
      expect(await prompt()).toBe("");
      for (let reload = 0; reload < 2; reload += 1) {
        let plugin = hostCtx.plugin(PotetoModeService);
        await plugin.await();
        const reloadPoteto = async (): Promise<void> => {
          await plugin.dispose();
          plugin = hostCtx.plugin(PotetoModeService);
          await plugin.await();
        };
        const compactedAt = lastTurn;
        emitSessionEvent({
          type: "compaction/end",
          seq: SessionSeq(0),
          time: 0,
          data: { compactionId: "fixture" as CompactionId, turn: null },
        });
        expect(await checkReminder(compactedAt + 1)).toBe(false);
        if (reload === 0) {
          const service = hostCtx.get("pstackPotetoMode")!;
          const defaults = { contextPercent: 70, triggerTurns: 2, repeatTurns: 2 };
          service.setCheckpointSettings(defaults);
          const newAgent = { session: { id: "new-session", header: {} } } as Agent;
          await agentEvents(hostCtx, newAgent).serial("agent/created", { source: "startup" });
          expect(checkpointSettings.get(newAgent.session.id)).toEqual(defaults);
          expect(subagentModelRestrictions.get(newAgent.session.id)).toBe(false);
          service.setSubagentModelRestrictionDefault(true);
          await agentEvents(hostCtx, agent).serial("agent/created", { source: "resume" });
          await agentEvents(hostCtx, child).serial("agent/created", { source: "startup" });
          expect(await service.restrictsSubagentModels(agent.session.id)).toBe(false);
          expect(await service.restrictsSubagentModels(newAgent.session.id)).toBe(false);
          expect(await service.restrictsSubagentModels(child.session.id)).toBe(true);
          service.setSubagentModelRestrictionDefault(false);
          await reloadPoteto();
          await agentEvents(hostCtx, child).serial("agent/created", { source: "resume" });
          const reloaded = hostCtx.get("pstackPotetoMode")!;
          expect(reloaded.getSubagentModelRestrictionDefault()).toEqual({ enabled: false });
          expect(await reloaded.restrictsSubagentModels(child.session.id)).toBe(true);
        }
        expect(await checkReminder(compactedAt + 2)).toBe(false);
        if (reload === 0) {
          expect(await checkReminder(compactedAt + 9)).toBe(false);
          expect(await checkReminder(compactedAt + 10)).toBe(true);
          expect(await reminderText()).toBe(DEFAULT_POTETO_CHECKPOINT_PROMPT);
          await reloadPoteto();
          expect(await checkReminder(compactedAt + 11)).toBe(false);
          expect(await checkReminder(compactedAt + 19)).toBe(false);
          hostCtx.get("pstackPotetoMode")!.setCheckpointPrompt("Custom checkpoint reminder.");
          expect(await checkReminder(compactedAt + 20)).toBe(true);
          expect(await reminderText()).toBe("Custom checkpoint reminder.");
        } else {
          emitSessionEvent({
            type: "assistant/attempt",
            seq: SessionSeq(1),
            time: 1,
            data: {
              turn: compactedAt + 2,
              step: 1,
              stream: [
                {
                  type: "chunk",
                  time: 1,
                  chunk: { type: "usage", usage: { inputTokens: 600, outputTokens: 0 } },
                },
              ],
            },
          });
          await reloadPoteto();
          expect(await checkReminder(compactedAt + 3)).toBe(true);
        }
        const service = hostCtx.get("pstackPotetoMode")!;
        const maintenance = hostCtx.get("pstackPotetoMaintenance") as PotetoMaintenanceService;
        expect(await maintenance.scanLegacySessions()).toEqual({ sessions: [], failures: [] });
        const enabledPrompt = await prompt();
        expect(enabledPrompt.match(/Poteto workflow is /g)).toHaveLength(1);
        expect(enabledPrompt).toContain("non-negotiables");
        expect(enabledPrompt).toContain("Do not rely on earlier summaries");
        expect(enabledPrompt).toContain(skillContent);
        expect(enabledPrompt).toContain(
          "Poteto-mode resource root:\n  /fixture/skills/poteto-mode/",
        );
        expect(enabledPrompt).toContain(
          "Resolve relative paths exactly as written in the poteto-mode instructions against this root, including paths that use `..`. Do not add or substitute directory names.",
        );
        expect(enabledPrompt).not.toContain("<skill_resources>");
        expect(enabledPrompt).not.toContain("Base directory for this skill");
        expect(await prompt(child)).toBe("");
        expect(await replacementText("pstack:poteto-contract")).toEqual([]);
        committedSections = {
          sections: [
            { name: "pstack:poteto-contract", order: 0, text: "Poteto workflow is active." },
            { name: "pstack:poteto-workflow", order: 10, text: "Previous workflow instructions." },
          ],
          complete: false,
          needsRebuild: false,
        };
        expect(await replacementText("pstack:poteto-contract")).toEqual([
          { type: "text", text: "" },
        ]);
        expect(visible()).toEqual(["other"]);
        if (reload === 0) {
          registerTool("subagent_fork");
          expect(visible()).toEqual(["other"]);
        }
        releaseRoot();
        const ptc = new PtcToolRegistry(agent.ctx, { name: "run_code" });
        releaseRoot = tools.setRoot(ptc);
        const bindings = () => ptc.bindings(agent).map(({ name }) => name);
        expect(tools.getAll(agent).map(({ name }) => name)).toEqual(["run_code"]);
        expect(tools.get("subagent", agent)).toBeUndefined();
        expect(tools.get("list_subagent_models", agent)).toBeUndefined();
        expect(bindings()).toEqual(["pstack_subagent", "other"]);
        await service.setEnabled(agent.session.id, false);
        expect(bindings()).toEqual([
          "subagent",
          "pstack_subagent",
          "list_subagent_models",
          "other",
          "subagent_fork",
        ]);
        await service.setEnabled(agent.session.id, true);
        expect(bindings()).toEqual(["pstack_subagent", "other"]);
        releaseRoot();
        releaseRoot = tools.setRoot(native);
        await service.setEnabled(agent.session.id, false);
        expect(await prompt()).toBe("");
        expect(await replacementText("pstack:poteto-contract")).toEqual([
          { type: "text", text: "" },
        ]);
        expect(await replacementText("pstack:poteto-workflow")).toEqual([
          { type: "text", text: "" },
        ]);
        committedSections = {
          ...committedSections,
          sections: committedSections.sections.map((section) => ({
            ...section,
            order: 0,
            text: "",
          })),
        };
        expect(await replacementText("pstack:poteto-contract")).toEqual([]);
        expect(await replacementText("pstack:poteto-workflow")).toEqual([]);
        expect(visible()).toEqual(["subagent", "subagent_fork", "list_subagent_models", "other"]);
        if (reload === 0) {
          // Sessions without a saved mode still follow the current global default.
          modes.delete(agent.session.id);
          pstackSettings.updateSettings({ potetoDefault: true });
          await checkReminder(lastTurn + 1);
          expect(visible()).toEqual(["other"]);
          expect(await prompt()).toBe(enabledPrompt);
          pstackSettings.updateSettings({ potetoDefault: false });
          await checkReminder(lastTurn + 1);
          expect(visible()).toEqual(["subagent", "subagent_fork", "list_subagent_models", "other"]);
          expect(await prompt()).toBe("");
        }
        await service.setEnabled(agent.session.id, true);
        expect(await prompt()).toBe(enabledPrompt);
        expect(visible()).toEqual(["other"]);
        if (reload === 0) {
          const readFailure = new Error("settings are unreadable");
          const read = vi.spyOn(pstackSettings, "readSettings").mockImplementation(() => {
            throw readFailure;
          });
          const savedCheckpoint = checkpointSettings.get(agent.session.id)!;
          try {
            expect(await prompt()).toBe(enabledPrompt);
            await checkReminder(lastTurn + 1);
            expect(read).not.toHaveBeenCalled();

            modes.delete(agent.session.id);
            await expect(prompt()).rejects.toThrow(readFailure);
            await expect(checkReminder(lastTurn + 1)).rejects.toThrow(readFailure);

            modes.set(agent.session.id, { enabled: true });
            checkpointSettings.delete(agent.session.id);
            await expect(checkReminder(lastTurn + 1)).rejects.toThrow(readFailure);
          } finally {
            read.mockRestore();
            modes.set(agent.session.id, { enabled: true });
            checkpointSettings.set(agent.session.id, savedCheckpoint);
          }
        }
        await plugin.dispose();
        expect(await prompt()).toBe("");
        expect(hostCtx.get("pstackPotetoMaintenance")).toBeUndefined();
        expect(visible()).toEqual(["subagent", "subagent_fork", "list_subagent_models", "other"]);
        committedSections = { sections: [], complete: false, needsRebuild: false };
      }
      await childScope.dispose();
      await scope.dispose();
    } finally {
      await host.dispose();
      rmSync(home, { recursive: true, force: true });
    }
  });
});
