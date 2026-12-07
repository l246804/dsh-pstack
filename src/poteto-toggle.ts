/** Session-scoped poteto-workflow switch. */

import { Service } from "@deepseek-ai/cordis";
import type { Context } from "@deepseek-ai/cordis";
import type { Agent } from "@deepseek-ai/dsh-agent";
import type {} from "@deepseek-ai/dsh-agent-team";
import type { AgentPresetRegistry } from "@deepseek-ai/dsh-agent-preset-registry";
import type {} from "@deepseek-ai/dsh-compaction/types";
import type { ConfigEditor } from "@deepseek-ai/dsh-config-editor";
import { lastAssistantStreamChunk } from "@deepseek-ai/dsh-llm";
import type { SessionId } from "@deepseek-ai/dsh-session";
import { renderSkillContent } from "@deepseek-ai/dsh-skill";
import type { Domain, KvTable } from "@deepseek-ai/dsh-storage-domain";
import { TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import type {} from "@deepseek-ai/dsh-token-meter";
import type {} from "@deepseek-ai/dsh-tools";
import type {} from "@deepseek-ai/dsh-system-prompt";
import type {} from "@deepseek-ai/dsh-typert-registry";

import {
  advanceCheckpoint,
  initialCheckpointState,
  resetCheckpointAfterCompaction,
  type CheckpointState,
} from "./poteto/checkpoint.ts";
import {
  parsePotetoCheckpointSettings,
  type PotetoCheckpointSettings,
} from "./poteto/checkpoint-settings.ts";
import { PotetoMaintenanceService } from "./poteto/maintenance-service.ts";
import {
  potetoWorkflowApplies,
  potetoSupportsPreset,
  resolvePotetoEnabled,
  shouldSeedPotetoDefault,
} from "./poteto/preset-gate.ts";
import { createPotetoProjectionDefinition } from "./poteto/projection.ts";
import {
  potetoDomainSpec,
  readPotetoMode,
  writePotetoMode,
  type PotetoModeTable,
} from "./poteto/storage.ts";
import { POTETO_SERVICE } from "./poteto/remote.ts";
import {
  EMPTY_SETTINGS,
  readSettings,
  writeSettings,
  type PstackSettings,
} from "./poteto/settings.ts";

export const name = "pstack-poteto-toggle";

declare module "@deepseek-ai/cordis" {
  interface Context {
    pstackPotetoMode: PotetoModeService;
  }
}

const SECTION_NAME = "pstack:poteto-workflow";
const SECTION_ORDER = 0;
const SECTION_OPENING = "Poteto workflow is active for this session.";
const CHECKPOINT_CONTEXT_NAME = "pstack:poteto-checkpoint";
const CHECKPOINT_CONTEXT_ORDER = 1;
// A one-turn interval can share one snapshot across turns when DSH deduplicates identical context.
const CHECKPOINT_TEXT = `Poteto workflow checkpoint. In the system prompt, find the section beginning “${SECTION_OPENING}” Re-read its opening instructions and the full poteto-mode skill that follows. Apply all relevant rules and required steps before continuing the current request.`;
const AGENT_TEAM_ENTRY = "@deepseek-ai/dsh-agent-team";
/** Keep single-child delegation and discovery on the pstack path during Poteto (ADR-0019). */
const POTETO_RESTRICTED_NATIVE_TOOLS = [
  "subagent",
  "subagent_fork",
  "list_subagent_models",
] as const;

/** Toggle poteto workflow for one Session. */
export class PotetoModeService extends TypertRemoteService {
  static inject = [
    "agents",
    "skills",
    "sessionProjections",
    "storageDomain",
    "systemPrompt",
    "typert",
    "pstackHome",
  ];

  private readonly lifts = new WeakMap<Agent, () => void>();
  private readonly restricting = new WeakSet<Agent>();
  private readonly seededDefaults = new WeakSet<Agent>();
  private readonly pendingCheckpointStates = new Map<
    string,
    { state: CheckpointState | undefined; write: Promise<void> }
  >();
  private readonly checkpointSettingsWrites = new WeakMap<
    Agent,
    Promise<PotetoCheckpointSettings>
  >();
  private settings: PstackSettings = EMPTY_SETTINGS;
  private sectionText = "";
  private domainReady!: Promise<Domain<typeof potetoDomainSpec>>;
  private modeTable!: PotetoModeTable;
  private checkpointTable!: KvTable<string, PotetoCheckpointSettings>;
  private checkpointStateTable!: KvTable<string, CheckpointState>;

  constructor(ctx: Context) {
    super(ctx, POTETO_SERVICE);
  }

  protected async [Service.init](): Promise<void> {
    this.settings = readSettings();
    this.domainReady = this.ctx.storageDomain.open(potetoDomainSpec);
    this.ctx.effect(
      () =>
        this.ctx.on(
          "agent/created",
          async ({ agent, source }) => {
            if (source === "resume" || source === "compact") return undefined;
            const enabled = this.settings.restrictSubagentModels;
            const table = (await this.domainReady).table("restrict_subagent_models");
            if (table.get(agent.session.id) === undefined)
              await table.put(agent.session.id, enabled);
            return undefined;
          },
          { global: true },
        ),
      "pstack.poteto-toggle.subagent-model-default",
    );
    const domain = await this.domainReady;
    this.modeTable = domain.table("poteto_modes");
    this.checkpointTable = domain.table("poteto_checkpoints");
    this.checkpointStateTable = domain.table("poteto_checkpoint_states");
    this.ctx.effect(() => () => domain.close(), "pstack.poteto-toggle.domain");
    this.ctx.effect(
      () => () => {
        for (const agent of this.ctx.agents.list()) this.clearNativeToolsRestriction(agent);
      },
      "pstack.poteto-toggle.native-tools",
    );
    // The child service repairs old logs before projections read the sidecar.
    await this.ctx.plugin(PotetoMaintenanceService, { table: this.modeTable }).await();
    await this.ctx.sessionProjections.register(
      createPotetoProjectionDefinition((header) =>
        resolvePotetoEnabled({
          agentPreset: header.agentPreset,
          selected: readPotetoMode(this.modeTable, header.id),
          byDefault: this.settings.potetoDefault,
        }),
      ),
    );
    const skill = await this.ctx.skills.get("poteto-mode", {});
    if (skill === undefined) throw new Error("poteto-mode skill is not available");
    this.sectionText = [
      `${SECTION_OPENING} Before acting on every user request, follow the poteto-mode skill below, including all non-negotiables. Do not rely on earlier summaries. Do not skip any required step or rule it names.`,
      "",
      renderSkillContent(skill),
    ].join("\n");

    this.ctx.effect(
      () =>
        this.ctx.systemPrompt.section({
          name: "pstack:poteto-contract",
          order: 0,
          text: "",
        }),
      "pstack.poteto-toggle.withdraw-legacy-contract()",
    );

    this.ctx.effect(
      () =>
        this.ctx.systemPrompt.section({
          name: SECTION_NAME,
          order: SECTION_ORDER,
          interpolate: false,
          text: ({ agent }) =>
            agent !== undefined && this.workflowAppliesTo(agent) ? this.sectionText : "",
        }),
      "pstack.poteto-toggle.section()",
    );

    this.ctx.effect(
      () =>
        this.ctx.systemPrompt.context({
          name: CHECKPOINT_CONTEXT_NAME,
          order: CHECKPOINT_CONTEXT_ORDER,
          required: true,
          interpolate: false,
          text: ({ agent }) => {
            if (agent === undefined || !this.workflowAppliesTo(agent)) return "";
            const state = this.readCheckpointState(agent.session.id);
            return state !== undefined && state.remindTurn === state.turn ? CHECKPOINT_TEXT : "";
          },
        }),
      "pstack.poteto-toggle.checkpoint-context()",
    );

    this.ctx.effect(
      () =>
        this.ctx.on("agent/created", async ({ agent }) => {
          if (agent.session.header.origin === "subagent") return undefined;
          if (potetoSupportsPreset(this.presetOf(agent))) await this.checkpointSettingsFor(agent);
          await this.seedDefaultMode(agent);
          if (this.isEnabledFor(agent)) this.ensureNativeToolsRestricted(agent);
          return undefined;
        }),
      "pstack.poteto-toggle.agent-created",
    );

    this.ctx.effect(
      () =>
        this.ctx.on(
          "agent/pre-step",
          async ({ agent, turn }, next) => {
            const decision = await next();
            if (decision.kind === "reject") return decision;
            if (this.workflowAppliesTo(agent)) {
              this.ensureNativeToolsRestricted(agent);
              const settings = await this.checkpointSettingsFor(agent);
              if (this.workflowAppliesTo(agent)) await this.advanceReminder(agent, turn, settings);
            }
            return decision;
          },
          { prepend: true },
        ),
      "pstack.poteto-toggle.pre-step",
    );

    this.ctx.effect(
      () =>
        this.ctx.on(
          "session/event",
          (session, event) => {
            if (
              event.type !== "compaction/end" &&
              event.type !== "assistant/message" &&
              event.type !== "assistant/attempt"
            )
              return;
            const agent = this.ctx.agents.get(session.id);
            if (agent === undefined) return;
            if (event.type === "compaction/end") {
              if (event.data.error !== undefined || !this.workflowAppliesTo(agent)) return;
              const turn = event.data.turn ?? this.ctx.agents.turnBoundaryOf(session).lastTurn;
              return this.saveCheckpointState(session.id, resetCheckpointAfterCompaction(turn));
            }

            const state = this.readCheckpointState(session.id);
            if (!state?.awaitingContextUsage) return;
            // Use the same usage sources as DSH's token meter. Equal counts can be new samples.
            const usage =
              (event.type === "assistant/message" ? event.data.usage : undefined) ??
              lastAssistantStreamChunk(event.data.stream, "usage")?.usage;
            if (usage !== undefined) {
              return this.saveCheckpointState(session.id, {
                ...state,
                awaitingContextUsage: false,
              });
            }
          },
          { global: true },
        ),
      "pstack.poteto-toggle.checkpoint-session-events",
    );

    this.ctx.effect(
      () =>
        this.ctx.on(
          "session/flush",
          (session) => this.pendingCheckpointStates.get(session.id)?.write,
          { global: true },
        ),
      "pstack.poteto-toggle.checkpoint-flush",
    );

    this.ctx.effect(
      () =>
        this.ctx.on("tools/change", () => {
          this.reconcileNativeTools();
        }),
      "pstack.poteto-toggle.tools-change",
    );

    // Agents created before this service finished initializing missed agent/created; catch them up.
    for (const agent of this.ctx.agents.list()) {
      if (
        agent.session.header.origin !== "subagent" &&
        potetoSupportsPreset(this.presetOf(agent))
      ) {
        await this.checkpointSettingsFor(agent);
      }
    }
    this.reconcileNativeTools();
  }

  /** Whether poteto workflow is on for one exact Agent scope. */
  isEnabledFor(agent: Agent): boolean {
    return resolvePotetoEnabled({
      agentPreset: this.presetOf(agent),
      selected: readPotetoMode(this.modeTable, agent.session.id),
      byDefault: this.settings.potetoDefault,
    });
  }

  private workflowAppliesTo(agent: Agent): boolean {
    return potetoWorkflowApplies({
      enabled: this.isEnabledFor(agent),
      origin: agent.session.header.origin,
    });
  }

  /** The preset this Session runs under, reading the durable log record before the creation header. */
  private presetOf(agent: Agent): string | undefined {
    const registry = this.ctx.get("agentPresets") as AgentPresetRegistry | undefined;
    return registry?.presetForSession(agent.session) ?? agent.session.header.agentPreset;
  }

  /**
   * Read the saved switch for one Session id. A non-live Session has no header
   * to apply the preset gate to, so this reports the stored selection; the
   * switch and badge only render for live Sessions, which take the gated path.
   */
  status(sessionId: string): { enabled: boolean } {
    const agent = this.ctx.agents.get(sessionId as SessionId);
    const selected = readPotetoMode(this.modeTable, sessionId);
    return {
      enabled:
        agent === undefined ? (selected ?? this.settings.potetoDefault) : this.isEnabledFor(agent),
    };
  }

  /** Read the global default used by new sessions. */
  getDefault(): { enabled: boolean } {
    return { enabled: this.settings.potetoDefault };
  }

  /** Save the global default used by new sessions. */
  setDefault(enabled: boolean, signal?: AbortSignal): { enabled: boolean } {
    signal?.throwIfAborted();
    this.persistSettings({ potetoDefault: enabled });
    // Only sessions created before this build can still lack an explicit
    // selection and depend on the live default, so re-apply tool denial for them.
    this.reconcileNativeTools();
    return { enabled };
  }

  getSubagentModelRestrictionDefault(): { enabled: boolean } {
    return { enabled: this.settings.restrictSubagentModels };
  }

  setSubagentModelRestrictionDefault(enabled: boolean, signal?: AbortSignal): { enabled: boolean } {
    signal?.throwIfAborted();
    this.persistSettings({ restrictSubagentModels: enabled });
    return { enabled };
  }

  async restrictsSubagentModels(sessionId: SessionId): Promise<boolean> {
    const domain = await this.domainReady;
    return domain.table("restrict_subagent_models").get(sessionId) ?? false;
  }

  /** Read the checkpoint reminder defaults for new sessions. */
  getCheckpointSettings(): PotetoCheckpointSettings {
    return this.settings.potetoCheckpoint;
  }

  /** Save the checkpoint reminder defaults for new sessions. */
  setCheckpointSettings(
    settings: PotetoCheckpointSettings,
    signal?: AbortSignal,
  ): PotetoCheckpointSettings {
    signal?.throwIfAborted();
    const normalized = parsePotetoCheckpointSettings(settings);
    this.persistSettings({ potetoCheckpoint: normalized });
    return normalized;
  }

  /** Read the Agent Teams default used by new sessions. */
  getAgentTeamDefault(): { enabled: boolean } {
    const config = this.agentTeamConfig();
    return { enabled: config?.current["defaultEnabled"] === true };
  }

  /** Save the Agent Teams default used by new sessions. */
  async setAgentTeamDefault(enabled: boolean, signal?: AbortSignal): Promise<{ enabled: boolean }> {
    signal?.throwIfAborted();
    const config = this.agentTeamConfig();
    if (config === undefined) throw new Error("Agent Teams configuration is not available");
    await config.editor.edit(config.entry, (current) => ({ ...current, defaultEnabled: enabled }));
    return { enabled };
  }

  private agentTeamConfig():
    | {
        readonly editor: ConfigEditor;
        readonly entry: ReturnType<ConfigEditor["entries"]>[number];
        readonly current: Record<string, unknown>;
      }
    | undefined {
    const editor = this.ctx.get("configEditor") as ConfigEditor | undefined;
    if (editor === undefined) return undefined;
    const config = editor
      .configuration()
      .find(({ entry }) => entry.options.name === AGENT_TEAM_ENTRY);
    if (config === undefined) return undefined;
    return {
      editor,
      entry: config.entry,
      current: { ...config.inherited, ...config.override },
    };
  }

  /** Save the switch for one Session id. */
  async setEnabled(
    sessionId: string,
    enabled: boolean,
    signal?: AbortSignal,
  ): Promise<{ enabled: boolean }> {
    signal?.throwIfAborted();
    const agent = this.ctx.agents.get(sessionId as SessionId);
    if (agent === undefined) throw new Error(`session ${sessionId} is not live`);
    const preset = this.presetOf(agent);
    if (enabled && preset !== undefined && !potetoSupportsPreset(preset)) {
      throw new Error(`the poteto workflow is not available for the "${preset}" agent preset`);
    }
    if (this.isEnabledFor(agent) !== enabled) {
      if (enabled) await this.saveCheckpointState(sessionId);
      await writePotetoMode(this.modeTable, sessionId, enabled);
      if (!enabled) await this.saveCheckpointState(sessionId);
    }
    if (enabled) this.ensureNativeToolsRestricted(agent);
    else this.clearNativeToolsRestriction(agent);
    return { enabled };
  }

  /**
   * Record the resolved default as an explicit selection for a new Session. The
   * sidecar then holds the creation-time value, so a later change to the global
   * default cannot flip this Session, and the projection paints it on first pass.
   */
  private async seedDefaultMode(agent: Agent): Promise<void> {
    if (this.seededDefaults.has(agent)) return;
    const selected = readPotetoMode(this.modeTable, agent.session.id);
    const seed = shouldSeedPotetoDefault({ agentPreset: this.presetOf(agent), selected });
    if (!seed) return;
    this.seededDefaults.add(agent);
    try {
      await writePotetoMode(this.modeTable, agent.session.id, this.settings.potetoDefault);
    } catch {
      // Best effort: a failed seed falls back to the live default in isEnabledFor.
      this.seededDefaults.delete(agent);
    }
  }

  /** Apply the restrictions before registration and inside program tool registries. */
  private ensureNativeToolsRestricted(agent: Agent): void {
    if (this.lifts.has(agent) || this.restricting.has(agent)) return;
    this.restricting.add(agent);
    try {
      this.lifts.set(agent, agent.ctx.tools.restrict({ deny: POTETO_RESTRICTED_NATIVE_TOOLS }));
    } finally {
      this.restricting.delete(agent);
    }
  }

  private reconcileNativeTools(): void {
    for (const agent of this.ctx.agents.list()) {
      if (this.workflowAppliesTo(agent)) this.ensureNativeToolsRestricted(agent);
      else this.clearNativeToolsRestriction(agent);
    }
  }

  private clearNativeToolsRestriction(agent: Agent): void {
    this.lifts.get(agent)?.();
    this.lifts.delete(agent);
  }

  private persistSettings(patch: Partial<PstackSettings>): void {
    // Re-read before merging so another profile sharing `$DSH_HOME` does not
    // lose its unrelated settings to this instance's startup snapshot.
    const next = { ...readSettings(), ...patch };
    writeSettings(next);
    this.settings = next;
  }

  private checkpointSettingsFor(agent: Agent): Promise<PotetoCheckpointSettings> {
    const sessionId = agent.session.id;
    const saved = this.checkpointTable.get(sessionId);
    if (saved !== undefined) return Promise.resolve(saved);
    const pending = this.checkpointSettingsWrites.get(agent);
    if (pending !== undefined) return pending;

    const settings = this.settings.potetoCheckpoint;
    const write = this.checkpointTable
      .put(sessionId, settings)
      .then(() => settings)
      .finally(() => this.checkpointSettingsWrites.delete(agent));
    this.checkpointSettingsWrites.set(agent, write);
    return write;
  }

  private readCheckpointState(sessionId: string): CheckpointState | undefined {
    const pending = this.pendingCheckpointStates.get(sessionId);
    return pending === undefined ? this.checkpointStateTable.get(sessionId) : pending.state;
  }

  private saveCheckpointState(sessionId: string, state?: CheckpointState): Promise<void> {
    // Session events can arrive before the domain finishes writing the previous state.
    const write = (
      state === undefined
        ? this.checkpointStateTable.delete(sessionId)
        : this.checkpointStateTable.put(sessionId, state)
    )
      .then(() => undefined)
      .finally(() => {
        if (this.pendingCheckpointStates.get(sessionId)?.write === write) {
          this.pendingCheckpointStates.delete(sessionId);
        }
      });
    this.pendingCheckpointStates.set(sessionId, { state, write });
    return write;
  }

  /** Advance and save the checkpoint decision once per user turn. */
  private async advanceReminder(
    agent: Agent,
    turn: number,
    settings: PotetoCheckpointSettings,
  ): Promise<void> {
    const { session } = agent;
    const saved = this.readCheckpointState(session.id);
    if (saved?.turn === turn) return;

    const pressure = this.ctx.get("tokenMeter")?.contextPressure(session);
    const state = advanceCheckpoint(saved ?? initialCheckpointState(turn, settings), {
      turn,
      pressureTokens: pressure?.pressureTokens,
      contextWindow: pressure?.contextWindow,
      settings,
    });
    await this.saveCheckpointState(session.id, state);
  }
}

export default PotetoModeService;
