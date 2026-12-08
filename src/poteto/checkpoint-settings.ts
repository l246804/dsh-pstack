import { z } from "zod";

import { describeError } from "../lib/errors.ts";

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

export function normalizePotetoCheckpointSettings(value: unknown): PotetoCheckpointSettings {
  return readCheckpointSettings(value, false);
}

/** Parse one Remote write strictly; invalid input must not silently fall back. */
export function parsePotetoCheckpointSettings(value: unknown): PotetoCheckpointSettings {
  return readCheckpointSettings(value, true);
}

function readCheckpointSettings(value: unknown, strict: boolean): PotetoCheckpointSettings {
  const settings = { ...DEFAULT_POTETO_CHECKPOINT_SETTINGS };
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    if (strict) throw new TypeError("checkpoint settings must be an object");
    return settings;
  }
  for (const key of checkpointFields) {
    const field = readField(value as Record<string, unknown>, key);
    if (field !== undefined) settings[key] = field;
    else if (strict) {
      throw new TypeError(
        `${key} must be an integer from ${MINIMUM} to ${CHECKPOINT_FIELD_MAXIMUM[key]}`,
      );
    }
  }
  return settings;
}

/** The sidecar surface needed to seed one Session's checkpoint settings. */
export interface CheckpointSettingsTable {
  get(sessionId: string): PotetoCheckpointSettings | undefined;
  put(sessionId: string, settings: PotetoCheckpointSettings): Promise<void>;
}

/**
 * Read one Session's checkpoint settings, seeding the current defaults on first
 * use. A failed seed is best effort: the reminder still runs on the defaults and
 * the next access retries.
 */
export async function loadCheckpointSettings(
  table: CheckpointSettingsTable,
  sessionId: string,
  defaults: PotetoCheckpointSettings,
  warn: (message: string) => void = (message) => console.warn(message),
): Promise<PotetoCheckpointSettings> {
  const saved = table.get(sessionId);
  if (saved !== undefined) return saved;
  try {
    await table.put(sessionId, defaults);
  } catch (error) {
    warn(
      `[pstack] could not save checkpoint settings for session ${sessionId}: ${describeError(error)}`,
    );
  }
  return defaults;
}
