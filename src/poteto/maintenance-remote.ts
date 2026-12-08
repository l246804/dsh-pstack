/** Remote descriptors for the Host maintenance scan and repair queue. */

import { z } from "zod";
import type { RemoteResult } from "@deepseek-ai/dsh-typert-protocol";

import { codec, directMethods, parameter, remoteInfo } from "../lib/typert-method.ts";
import type {
  LegacySessionInfo,
  MaintenanceFailure,
  MaintenanceScanResult,
  RepairOutcome,
} from "./maintenance-types.ts";

export const POTETO_MAINTENANCE_SERVICE = "pstackPotetoMaintenance";

const sessionSchema = z
  .object({
    sessionId: z.string().min(1),
    workspace: z.string(),
    title: z.string(),
    enabled: z.boolean(),
    eventCount: z.number().int().nonnegative(),
  })
  .strict() satisfies z.ZodType<LegacySessionInfo>;
const failureSchema = z
  .object({ sessionId: z.string(), message: z.string() })
  .strict() satisfies z.ZodType<MaintenanceFailure>;
const scanSchema = z
  .object({ sessions: z.array(sessionSchema), failures: z.array(failureSchema) })
  .strict() satisfies z.ZodType<MaintenanceScanResult>;
const outcomeSchema = z
  .object({ repaired: z.number().int().nonnegative(), failed: z.array(failureSchema) })
  .strict() satisfies z.ZodType<RepairOutcome>;
const queuedSchema = z.object({ queued: z.number().int().nonnegative() }).strict();

const parseSessionIds = (value: unknown): readonly string[] => {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new TypeError("sessionIds must be an array of strings");
  }
  return value;
};

/** Client face for the maintenance methods owned by the repair service. */
export interface PstackPotetoMaintenanceNamespace {
  readonly pstackPotetoMaintenance: {
    scanLegacySessions(): Promise<RemoteResult<MaintenanceScanResult>>;
    queueLegacyRepair(sessionIds: readonly string[]): Promise<RemoteResult<{ queued: number }>>;
    consumeLegacyRepairResult(): Promise<RemoteResult<RepairOutcome | null>>;
  };
}

const method = directMethods(POTETO_MAINTENANCE_SERVICE);
export const pstackPotetoMaintenanceRemote = remoteInfo([
  method(
    "scanLegacySessions",
    codec("PstackLegacySessionScan", (value) => scanSchema.parse(value)),
  ),
  method(
    "queueLegacyRepair",
    codec("PstackLegacyRepairQueue", (value) => queuedSchema.parse(value)),
    [parameter("sessionIds", "PstackLegacySessionIds", parseSessionIds)],
  ),
  method(
    "consumeLegacyRepairResult",
    codec("PstackLegacyRepairOutcome", (value) =>
      value === null ? null : outcomeSchema.parse(value),
    ),
  ),
]);
