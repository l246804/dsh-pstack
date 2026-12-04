/** Poteto checkpoint reminder settings shared by Host storage and the client form. */

import { z } from "zod";

export interface PotetoCheckpointSettings {
  /** Context occupancy percentage that starts a checkpoint cycle. */
  readonly contextPercent: number;
  /** User turns after which the first checkpoint fires without context pressure. */
  readonly triggerTurns: number;
  /** User turns between reminders after the first checkpoint. */
  readonly repeatTurns: number;
}

export const DEFAULT_POTETO_CHECKPOINT_SETTINGS: PotetoCheckpointSettings = {
  contextPercent: 50,
  triggerTurns: 10,
  repeatTurns: 10,
};

const MIN_TURNS = 1;
const MAX_TURNS = 1000;

export const potetoCheckpointSettingsSchema = z.strictObject({
  contextPercent: z.number().int().min(1).max(100),
  triggerTurns: z.number().int().min(MIN_TURNS).max(MAX_TURNS),
  repeatTurns: z.number().int().min(MIN_TURNS).max(MAX_TURNS),
}) satisfies z.ZodType<PotetoCheckpointSettings>;

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function fallbackField(
  record: Record<string, unknown>,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = record[key];
  return isIntegerInRange(value, min, max) ? value : fallback;
}

/** Replace missing or invalid saved fields with defaults. */
export function normalizePotetoCheckpointSettings(value: unknown): PotetoCheckpointSettings {
  const record =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    contextPercent: fallbackField(
      record,
      "contextPercent",
      DEFAULT_POTETO_CHECKPOINT_SETTINGS.contextPercent,
      1,
      100,
    ),
    triggerTurns: fallbackField(
      record,
      "triggerTurns",
      DEFAULT_POTETO_CHECKPOINT_SETTINGS.triggerTurns,
      MIN_TURNS,
      MAX_TURNS,
    ),
    repeatTurns: fallbackField(
      record,
      "repeatTurns",
      DEFAULT_POTETO_CHECKPOINT_SETTINGS.repeatTurns,
      MIN_TURNS,
      MAX_TURNS,
    ),
  };
}

/** Parse one Remote write strictly; invalid input must not silently fall back. */
export function parsePotetoCheckpointSettings(value: unknown): PotetoCheckpointSettings {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("checkpoint settings must be an object");
  }
  const record = value as Record<string, unknown>;
  const contextPercent = record["contextPercent"];
  const triggerTurns = record["triggerTurns"];
  const repeatTurns = record["repeatTurns"];
  if (!isIntegerInRange(contextPercent, 1, 100)) {
    throw new TypeError("contextPercent must be an integer from 1 to 100");
  }
  if (!isIntegerInRange(triggerTurns, MIN_TURNS, MAX_TURNS)) {
    throw new TypeError(`triggerTurns must be an integer from ${MIN_TURNS} to ${MAX_TURNS}`);
  }
  if (!isIntegerInRange(repeatTurns, MIN_TURNS, MAX_TURNS)) {
    throw new TypeError(`repeatTurns must be an integer from ${MIN_TURNS} to ${MAX_TURNS}`);
  }
  return { contextPercent, triggerTurns, repeatTurns };
}
