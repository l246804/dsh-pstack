/** Pure state machine for the poteto workflow checkpoint reminder. */

import {
  DEFAULT_POTETO_CHECKPOINT_SETTINGS,
  type PotetoCheckpointSettings,
} from "./checkpoint-settings.ts";

export interface CheckpointState {
  /** Last user turn seen by the machine. */
  readonly turn: number;
  /** Turn that begins the current trigger epoch. */
  readonly epochStartTurn: number;
  /** Turn that fired the latest checkpoint. */
  readonly lastReminderTurn: number;
  /** Whether the first checkpoint of the current epoch has fired. */
  readonly triggered: boolean;
  /** Turn whose request should carry the reminder, or null. */
  readonly remindTurn: number | null;
  /** Whether compaction is still waiting for the next provider usage sample. */
  readonly awaitingContextUsage: boolean;
}

export interface CheckpointInput {
  readonly turn: number;
  readonly pressureTokens?: number;
  readonly contextWindow?: number;
  readonly settings: PotetoCheckpointSettings;
}

/** The system prompt covers the first observed turn. Checkpoints can fire from the next turn. */
export function initialCheckpointState(
  turn: number,
  settings: PotetoCheckpointSettings = DEFAULT_POTETO_CHECKPOINT_SETTINGS,
): CheckpointState {
  return {
    turn,
    epochStartTurn: Math.max(0, turn - settings.triggerTurns),
    lastReminderTurn: 0,
    triggered: false,
    remindTurn: null,
    awaitingContextUsage: false,
  };
}

/** Start a new cycle from the turn where compaction finished. */
export function resetCheckpointAfterCompaction(turn: number): CheckpointState {
  return {
    turn,
    epochStartTurn: turn,
    lastReminderTurn: turn,
    triggered: false,
    remindTurn: null,
    awaitingContextUsage: true,
  };
}

/**
 * Advance one step. A new turn decides whether its first request carries the reminder.
 * Same-turn steps retain the decision so the reminder does not flicker.
 */
export function advanceCheckpoint(state: CheckpointState, input: CheckpointInput): CheckpointState {
  if (state.turn === input.turn) return state;

  const contextHigh =
    !state.awaitingContextUsage &&
    input.pressureTokens !== undefined &&
    input.contextWindow !== undefined &&
    input.contextWindow > 0 &&
    input.pressureTokens / input.contextWindow >= input.settings.contextPercent / 100;
  const due = state.triggered
    ? input.turn - state.lastReminderTurn >= input.settings.repeatTurns
    : contextHigh || input.turn - state.epochStartTurn >= input.settings.triggerTurns;

  return {
    ...state,
    turn: input.turn,
    remindTurn: due ? input.turn : null,
    triggered: due || state.triggered,
    lastReminderTurn: due ? input.turn : state.lastReminderTurn,
  };
}
