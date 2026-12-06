/** Durable per-session pstack settings kept outside the Session event log. */

import { z } from "zod";
import type { DomainSpec, DomainTableSpec } from "@deepseek-ai/dsh-storage-domain";

import type { CheckpointState } from "./checkpoint.ts";
import {
  potetoCheckpointSettingsSchema,
  type PotetoCheckpointSettings,
} from "./checkpoint-settings.ts";

/** One Session's saved poteto selection. */
export interface PotetoModeRecord {
  readonly enabled: boolean;
}

/** The per-Session table shape used by the Host and tests. */
export interface PotetoModeTable {
  get(sessionId: string): PotetoModeRecord | undefined;
  put(sessionId: string, record: PotetoModeRecord): Promise<void>;
  delete(sessionId: string): Promise<boolean>;
}

const potetoModesTable: DomainTableSpec<string, PotetoModeRecord> = {
  valueSchema: z.object({ enabled: z.boolean() }).strict() satisfies z.ZodType<PotetoModeRecord>,
};

const potetoCheckpointsTable: DomainTableSpec<string, PotetoCheckpointSettings> = {
  valueSchema: potetoCheckpointSettingsSchema,
};

const turn = z.number().int().nonnegative();
const potetoCheckpointStatesTable: DomainTableSpec<string, CheckpointState> = {
  valueSchema: z.strictObject({
    turn,
    epochStartTurn: turn,
    lastReminderTurn: turn,
    triggered: z.boolean(),
    remindTurn: turn.nullable(),
    awaitingContextUsage: z.boolean(),
  }),
};

/** Storage-domain declaration for the sidecar state. */
export const potetoDomainSpec = {
  name: "pstack",
  version: 1,
  layout: "per-record",
  tables: {
    poteto_modes: potetoModesTable,
    poteto_checkpoints: potetoCheckpointsTable,
    poteto_checkpoint_states: potetoCheckpointStatesTable,
    restrict_subagent_models: { valueSchema: z.boolean() },
  },
} satisfies DomainSpec;

/** Read one saved selection from the sidecar table. */
export function readPotetoMode(table: PotetoModeTable, sessionId: string): boolean | undefined {
  return table.get(sessionId)?.enabled;
}

/** Persist one selection durably; the domain write resolves after the backend. */
export async function writePotetoMode(
  table: PotetoModeTable,
  sessionId: string,
  enabled: boolean,
): Promise<void> {
  await table.put(sessionId, { enabled });
}
