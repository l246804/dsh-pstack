import type { Context } from "@deepseek-ai/cordis";
import type { Agent } from "@deepseek-ai/dsh-agent";
import type {} from "@deepseek-ai/dsh-compaction/types";
import { lastAssistantStreamChunk } from "@deepseek-ai/dsh-llm";
import type { Domain, KvTable } from "@deepseek-ai/dsh-storage-domain";
import type {} from "@deepseek-ai/dsh-system-prompt";
import type {} from "@deepseek-ai/dsh-token-meter";

import {
  advanceCheckpoint,
  initialCheckpointState,
  resetCheckpointAfterCompaction,
  type CheckpointState,
} from "./checkpoint.ts";
import { loadCheckpointSettings, type PotetoCheckpointSettings } from "./checkpoint-settings.ts";
import type { potetoDomainSpec } from "./storage.ts";
import { readSettings } from "../pstack/settings.ts";

/** Owns checkpoint sidecar writes, reminder context and session-event subscriptions. */
export class PotetoCheckpoints {
  private readonly pendingCheckpointStates = new Map<
    string,
    { state: CheckpointState | undefined; write: Promise<void> }
  >();
  private readonly checkpointSettingsWrites = new WeakMap<
    Agent,
    Promise<PotetoCheckpointSettings>
  >();
  private readonly checkpointTable: KvTable<string, PotetoCheckpointSettings>;
  private readonly checkpointStateTable: KvTable<string, CheckpointState>;

  constructor(
    private readonly ctx: Context,
    domain: Domain<typeof potetoDomainSpec>,
    private readonly workflowAppliesTo: (agent: Agent) => boolean,
    private readonly readReminderText: () => string,
  ) {
    this.checkpointTable = domain.table("poteto_checkpoints");
    this.checkpointStateTable = domain.table("poteto_checkpoint_states");
    this.ctx.effect(
      () =>
        this.ctx.systemPrompt.context({
          name: "pstack:poteto-checkpoint",
          order: 1,
          required: true,
          interpolate: false,
          text: ({ agent }) => {
            if (agent === undefined || !this.workflowAppliesTo(agent)) return "";
            const state = this.readCheckpointState(agent.session.id);
            return state !== undefined && state.remindTurn === state.turn
              ? this.readReminderText()
              : "";
          },
        }),
      "pstack.poteto-toggle.checkpoint-context()",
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
              return this.save(session.id, resetCheckpointAfterCompaction(turn));
            }

            const state = this.readCheckpointState(session.id);
            if (!state?.awaitingContextUsage) return;
            // Use the same usage sources as DSH's token meter. Equal counts can be new samples.
            const usage =
              (event.type === "assistant/message" ? event.data.usage : undefined) ??
              lastAssistantStreamChunk(event.data.stream, "usage")?.usage;
            if (usage !== undefined) {
              return this.save(session.id, {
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
  }

  settingsFor(agent: Agent): Promise<PotetoCheckpointSettings> {
    const sessionId = agent.session.id;
    const saved = this.checkpointTable.get(sessionId);
    if (saved !== undefined) return Promise.resolve(saved);
    const pending = this.checkpointSettingsWrites.get(agent);
    if (pending !== undefined) return pending;

    const write = loadCheckpointSettings(
      this.checkpointTable,
      sessionId,
      readSettings().potetoCheckpoint,
    ).finally(() => this.checkpointSettingsWrites.delete(agent));
    this.checkpointSettingsWrites.set(agent, write);
    return write;
  }

  private readCheckpointState(sessionId: string): CheckpointState | undefined {
    const pending = this.pendingCheckpointStates.get(sessionId);
    return pending === undefined ? this.checkpointStateTable.get(sessionId) : pending.state;
  }

  reset(sessionId: string): Promise<void> {
    return this.save(sessionId);
  }

  private save(sessionId: string, state?: CheckpointState): Promise<void> {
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

  async advance(agent: Agent, turn: number): Promise<void> {
    const settings = await this.settingsFor(agent);
    if (!this.workflowAppliesTo(agent)) return;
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
    await this.save(session.id, state);
  }
}
