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

const MINIMUM = 1;
export const CHECKPOINT_FIELD_MAXIMUM = {
  contextPercent: 100,
  triggerTurns: 1000,
  repeatTurns: 1000,
} as const satisfies Record<keyof PotetoCheckpointSettings, number>;

const checkpointFields = Object.keys(
  CHECKPOINT_FIELD_MAXIMUM,
) as (keyof PotetoCheckpointSettings)[];

export const potetoCheckpointSettingsSchema = z.strictObject({
  contextPercent: z.number().int().min(MINIMUM).max(CHECKPOINT_FIELD_MAXIMUM.contextPercent),
  triggerTurns: z.number().int().min(MINIMUM).max(CHECKPOINT_FIELD_MAXIMUM.triggerTurns),
  repeatTurns: z.number().int().min(MINIMUM).max(CHECKPOINT_FIELD_MAXIMUM.repeatTurns),
}) satisfies z.ZodType<PotetoCheckpointSettings>;

function readField(record: Record<string, unknown>, key: keyof PotetoCheckpointSettings) {
  const value = record[key];
  const max = CHECKPOINT_FIELD_MAXIMUM[key];
  if (typeof value === "number" && Number.isInteger(value) && value >= MINIMUM && value <= max) {
    return value;
  }
}

/** Replace missing or invalid saved fields with defaults. */
export function normalizePotetoCheckpointSettings(value: unknown): PotetoCheckpointSettings {
  const record =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const settings = { ...DEFAULT_POTETO_CHECKPOINT_SETTINGS };
  for (const key of checkpointFields) {
    settings[key] = readField(record, key) ?? settings[key];
  }
  return settings;
}

/** Parse one Remote write strictly; invalid input must not silently fall back. */
export function parsePotetoCheckpointSettings(value: unknown): PotetoCheckpointSettings {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("checkpoint settings must be an object");
  }
  const record = value as Record<string, unknown>;
  const settings = { ...DEFAULT_POTETO_CHECKPOINT_SETTINGS };
  for (const key of checkpointFields) {
    const value = readField(record, key);
    if (value === undefined) {
      throw new TypeError(
        `${key} must be an integer from ${MINIMUM} to ${CHECKPOINT_FIELD_MAXIMUM[key]}`,
      );
    }
    settings[key] = value;
  }
  return settings;
}
