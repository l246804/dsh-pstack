/** Session-scoped poteto-workflow switch. */

import { Service } from "@deepseek-ai/cordis";
import type { Context } from "@deepseek-ai/cordis";
import type { Agent } from "@deepseek-ai/dsh-agent";
import type { AgentPresetRegistry } from "@deepseek-ai/dsh-agent-preset-registry";
import { scopeOf } from "@deepseek-ai/dsh-scope";
import type { SessionId } from "@deepseek-ai/dsh-session";
import type { SkillDefinition } from "@deepseek-ai/dsh-skill";
import type { Domain } from "@deepseek-ai/dsh-storage-domain";
import { TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import type {} from "@deepseek-ai/dsh-system-prompt";
import type {} from "@deepseek-ai/dsh-typert-registry";

import {
  parsePotetoCheckpointSettings,
  type PotetoCheckpointSettings,
} from "./poteto/checkpoint-settings.ts";
import { parsePotetoCheckpointPrompt, POTETO_SECTION_OPENING } from "./poteto/checkpoint-prompt.ts";
import { PotetoCheckpoints } from "./poteto/checkpoint-lifecycle.ts";
import { AgentTeamSettings } from "./pstack/agent-team-settings.ts";
import { SubagentModelRestriction } from "./pstack/subagent-model-restriction.ts";
import { PotetoMaintenanceService } from "./poteto/maintenance-service.ts";
import {
  potetoRestrictsNativeTools,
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
import { loadPotetoWorkflowSkill } from "./poteto/workflow-skill.ts";
import { POTETO_SERVICE } from "./poteto/remote.ts";
import { readSettings, updateSettings, type PstackSettings } from "./pstack/settings.ts";
import { TOOL_NAME } from "./lib/tool-names.ts";

export const name = "pstack-poteto-toggle";

declare module "@deepseek-ai/cordis" {
  interface Context {
    pstackPotetoMode: PotetoModeService;
  }
}

const SECTION_NAME = "pstack:poteto-workflow";
const SECTION_ORDER = 0;
/** Keep single-child delegation and discovery on the pstack path during Poteto (ADR-0019). */
const POTETO_RESTRICTED_NATIVE_TOOLS = [
  "subagent",
  "subagent_fork",
  "list_subagent_models",
] as const;

function renderPotetoWorkflow(skill: Pick<SkillDefinition, "content" | "resourceBase">): string {
  const base = skill.resourceBase;
  const root = base?.kind === "directory" ? `${base.path.replace(/[\\/]+$/, "")}/` : undefined;
  return [
    `${POTETO_SECTION_OPENING} Before acting on every user request, follow the poteto-mode skill below, including all non-negotiables. Do not rely on earlier summaries. Do not skip any required step or rule it names.`,
    "",
    ...(root === undefined
      ? []
      : [
          "Poteto-mode resource root:",
          `  ${root}`,
          "",
          "Resolve relative paths exactly as written in the poteto-mode instructions against this root, including paths that use `..`. Do not add or substitute directory names.",
          "",
        ]),
    skill.content,
  ].join("\n");
}

/** Toggle poteto workflow for one Session. */
export class PotetoModeService extends TypertRemoteService {
  static inject = [
    "agents",
    "skills",
    "sessionProjections",
    "storageDomain",
    "systemPrompt",
    "tools",
    "typert",
    "pstackHome",
  ];

  private readonly lifts = new WeakMap<Agent, () => void>();
  private readonly restricting = new WeakSet<Agent>();
  private readonly seededDefaults = new WeakSet<Agent>();
  private readonly agentTeams: AgentTeamSettings;
  private checkpoints!: PotetoCheckpoints;
  private modelRestriction!: SubagentModelRestriction;
  private sectionText = "";
  private domainReady!: Promise<Domain<typeof potetoDomainSpec>>;
  private modeTable!: PotetoModeTable;

  constructor(ctx: Context) {
    super(ctx, POTETO_SERVICE);
    this.agentTeams = new AgentTeamSettings(ctx);
  }

  protected async [Service.init](): Promise<void> {
    // Fail startup on settings I/O errors before registering session behavior.
    readSettings();
    this.domainReady = this.ctx.storageDomain.open(potetoDomainSpec);
    this.modelRestriction = new SubagentModelRestriction(this.ctx, this.domainReady);
    const domain = await this.domainReady;
    this.modeTable = domain.table("poteto_modes");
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
      createPotetoProjectionDefinition(
        (header) => readPotetoMode(this.modeTable, header.id) ?? this.settings.potetoDefault,
      ),
    );
    const skill = await loadPotetoWorkflowSkill((name) => this.ctx.skills.get(name, {}));
    this.checkpoints = new PotetoCheckpoints(
      this.ctx,
      domain,
      (agent) => this.workflowAppliesTo(agent),
      () => this.settings.potetoCheckpointPrompt,
    );
    this.sectionText = renderPotetoWorkflow(skill);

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
        this.ctx.on("agent/created", async ({ agent }) => {
          if (agent.session.header.origin === "subagent") return undefined;
          if (potetoSupportsPreset(this.presetOf(agent))) await this.checkpoints.settingsFor(agent);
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
              await this.checkpoints.advance(agent, turn);
            } else {
              this.clearNativeToolsRestriction(agent);
            }
            return decision;
          },
          { prepend: true },
        ),
      "pstack.poteto-toggle.pre-step",
    );

    this.ctx.effect(
      () =>
        this.ctx.on("tools/change", () => {
          this.reconcileNativeTools();
        }),
      "pstack.poteto-toggle.tools-change",
    );

    // Initialize missing checkpoints for agents already live, then reconcile their tools.
    for (const agent of this.ctx.agents.list()) {
      if (
        agent.session.header.origin !== "subagent" &&
        potetoSupportsPreset(this.presetOf(agent))
      ) {
        await this.checkpoints.settingsFor(agent);
      }
    }
    this.reconcileNativeTools();
  }

  /** Whether poteto workflow is on for one exact Agent scope. */
  isEnabledFor(agent: Agent): boolean {
    const selected = readPotetoMode(this.modeTable, agent.session.id);
    return resolvePotetoEnabled({
      agentPreset: this.presetOf(agent),
      selected,
      byDefault: selected ?? this.settings.potetoDefault,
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
   * Read the effective switch for one Session id. A non-live Session has no header
   * to apply the preset gate to, so this uses the stored selection or global default; the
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
    updateSettings({ potetoDefault: enabled });
    // Sessions without a saved selection follow the live default; reconcile their tools.
    this.reconcileNativeTools();
    return { enabled };
  }

  getSubagentModelRestrictionDefault(): { enabled: boolean } {
    return { enabled: this.settings.restrictSubagentModels };
  }

  setSubagentModelRestrictionDefault(enabled: boolean, signal?: AbortSignal): { enabled: boolean } {
    signal?.throwIfAborted();
    updateSettings({ restrictSubagentModels: enabled });
    return { enabled };
  }

  async restrictsSubagentModels(sessionId: SessionId): Promise<boolean> {
    return this.modelRestriction.forSession(sessionId);
  }

  getCheckpointSettings(): PotetoCheckpointSettings {
    return this.settings.potetoCheckpoint;
  }

  setCheckpointSettings(
    settings: PotetoCheckpointSettings,
    signal?: AbortSignal,
  ): PotetoCheckpointSettings {
    signal?.throwIfAborted();
    const normalized = parsePotetoCheckpointSettings(settings);
    updateSettings({ potetoCheckpoint: normalized });
    return normalized;
  }

  getCheckpointPrompt(): { readonly prompt: string } {
    return { prompt: this.settings.potetoCheckpointPrompt };
  }

  setCheckpointPrompt(prompt: string, signal?: AbortSignal): { readonly prompt: string } {
    signal?.throwIfAborted();
    const normalized = parsePotetoCheckpointPrompt(prompt);
    updateSettings({ potetoCheckpointPrompt: normalized });
    return { prompt: normalized };
  }

  getAgentTeamDefault(): { enabled: boolean } {
    return this.agentTeams.getDefault();
  }

  setAgentTeamDefault(enabled: boolean, signal?: AbortSignal): Promise<{ enabled: boolean }> {
    return this.agentTeams.setDefault(enabled, signal);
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
      if (enabled) await this.checkpoints.reset(sessionId);
      await writePotetoMode(this.modeTable, sessionId, enabled);
      if (!enabled) await this.checkpoints.reset(sessionId);
    }
    if (enabled) this.ensureNativeToolsRestricted(agent);
    else this.clearNativeToolsRestriction(agent);
    return { enabled };
  }

  /**
   * Save the current default when a capable Session has no selection, including
   * on resume. Later global default changes leave the saved selection unchanged.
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

  private hasPstackSubagent(agent: Agent): boolean {
    return this.ctx.tools.getRegistration(TOOL_NAME, scopeOf(agent.ctx)) !== undefined;
  }

  private restrictsNativeToolsFor(agent: Agent): boolean {
    return potetoRestrictsNativeTools({
      enabled: this.isEnabledFor(agent),
      origin: agent.session.header.origin,
      hasPstackSubagent: this.hasPstackSubagent(agent),
    });
  }

  private ensureNativeToolsRestricted(agent: Agent): void {
    if (this.lifts.has(agent) || this.restricting.has(agent)) return;
    if (!this.restrictsNativeToolsFor(agent)) return;
    this.restricting.add(agent);
    try {
      this.lifts.set(agent, agent.ctx.tools.restrict({ deny: POTETO_RESTRICTED_NATIVE_TOOLS }));
    } finally {
      this.restricting.delete(agent);
    }
  }

  private reconcileNativeTools(): void {
    for (const agent of this.ctx.agents.list()) {
      if (this.restrictsNativeToolsFor(agent)) this.ensureNativeToolsRestricted(agent);
      else this.clearNativeToolsRestriction(agent);
    }
  }

  private clearNativeToolsRestriction(agent: Agent): void {
    this.lifts.get(agent)?.();
    this.lifts.delete(agent);
  }

  private get settings(): PstackSettings {
    // Preserve I/O errors: substituting defaults would silently change workflow behavior.
    return readSettings();
  }
}

export default PotetoModeService;
