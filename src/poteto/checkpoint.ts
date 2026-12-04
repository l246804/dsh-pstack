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
  /** Whether the old context sample must be ignored until a new one arrives. */
  readonly suppressContext: boolean;
  /** Occupancy numerator captured when compaction started suppression. */
  readonly suppressedPressureTokens: number | null;
}

export interface CheckpointInput {
  readonly turn: number;
  readonly pressureTokens?: number;
  readonly contextWindow?: number;
  readonly settings: PotetoCheckpointSettings;
}

/** Start a machine for one agent at the given turn. */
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
    suppressContext: false,
    suppressedPressureTokens: null,
  };
}

/** Reset the cycle after a successful compaction; keep the next turn as the new epoch. */
export function resetCheckpointAfterCompaction(
  state: CheckpointState,
  turn: number,
  pressureTokens?: number,
): CheckpointState {
  return {
    ...state,
    turn,
    epochStartTurn: turn,
    lastReminderTurn: turn,
    triggered: false,
    remindTurn: null,
    suppressContext: true,
    suppressedPressureTokens: pressureTokens ?? null,
  };
}

function clearSuppression(state: CheckpointState, pressureTokens?: number): CheckpointState {
  if (!state.suppressContext) return state;
  if (
    state.suppressedPressureTokens === null ||
    pressureTokens === undefined ||
    pressureTokens !== state.suppressedPressureTokens
  ) {
    return { ...state, suppressContext: false, suppressedPressureTokens: null };
  }
  return state;
}

/**
 * Advance one step. A new turn decides whether its first request carries the reminder.
 * Same-turn steps retain the decision so the reminder does not flicker.
 */
export function advanceCheckpoint(state: CheckpointState, input: CheckpointInput): CheckpointState {
  const next = clearSuppression(state, input.pressureTokens);
  if (next.turn === input.turn) return next;

  const contextHigh =
    !next.suppressContext &&
    input.pressureTokens !== undefined &&
    input.contextWindow !== undefined &&
    input.contextWindow > 0 &&
    input.pressureTokens / input.contextWindow >= input.settings.contextPercent / 100;
  const due = next.triggered
    ? input.turn - next.lastReminderTurn >= input.settings.repeatTurns
    : contextHigh || input.turn - next.epochStartTurn >= input.settings.triggerTurns;

  return {
    ...next,
    turn: input.turn,
    remindTurn: due ? input.turn : null,
    triggered: due || next.triggered,
    lastReminderTurn: due ? input.turn : next.lastReminderTurn,
    suppressContext: next.suppressContext,
    suppressedPressureTokens: next.suppressedPressureTokens,
  };
}
