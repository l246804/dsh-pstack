/**
 * One-off maintenance for Sessions written before the storageDomain switch.
 * Remove together with maintenance-remote.ts, maintenance-types.ts, and
 * MaintenanceSettingsPage.tsx when the migration window closes.
 */

import { copyFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { constants, zstdCompressSync, zstdDecompressSync } from "node:zlib";
import { z } from "zod";

import { writeFileAtomically } from "../lib/atomic-write.ts";
import { describeError } from "../lib/errors.ts";
import { pstackHomePaths } from "../pstack/home.ts";
import type {
  LegacySessionInfo,
  MaintenanceFailure,
  MaintenanceScanResult,
  RepairOutcome,
  RepairQueue,
} from "./maintenance-types.ts";
import type { PotetoModeTable } from "./storage.ts";

const RETIRED_EVENT = "poteto/mode";
const ZSTD_CHECKSUM = { params: { [constants.ZSTD_c_checksumFlag]: 1 } };

const repairQueueSchema = z
  .object({
    version: z.literal(1),
    createdAt: z.number(),
    sessionIds: z.array(z.string().min(1)),
  })
  .strict() satisfies z.ZodType<RepairQueue>;

/** The repair queue file exists but its content is not a valid queue. */
export class CorruptRepairQueueError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CorruptRepairQueueError";
  }
}

/** One stored Session resolved from the persistence service. */
export interface StoredSessionRef {
  readonly sessionId: string;
  readonly workspace?: string;
  readonly logPath: string;
}

/** Result of rewriting one Session's log and sidecar record. */
export interface LegacyRepairResult {
  readonly changed: boolean;
  readonly backupPath?: string;
  readonly previousRecord?: { readonly enabled: boolean };
}

type StoredEvent = Record<string, unknown>;

interface ParsedLog {
  readonly headerLine: string;
  readonly events: readonly StoredEvent[];
}

const ZSTD_MAGIC = 0xfd2fb528;
const ZSTD_SKIPPABLE_MAGIC_MIN = 0x184d2a50;
const ZSTD_SKIPPABLE_MAGIC_MAX = 0x184d2a5f;

interface ZstdFrameRange {
  readonly start: number;
  readonly end: number;
}

interface ZstdFrameScan {
  readonly frames: readonly ZstdFrameRange[];
  readonly tornStart?: number;
}

/** Locate complete Zstandard frame ranges; tornStart marks an incomplete final frame. */
function scanZstdFrames(buffer: Buffer): ZstdFrameScan {
  const frames: ZstdFrameRange[] = [];
  let offset = 0;

  while (offset < buffer.length) {
    const start = offset;
    if (buffer.length - offset < 4) return { frames, tornStart: start };
    const magic = buffer.readUInt32LE(offset);
    if (magic >= ZSTD_SKIPPABLE_MAGIC_MIN && magic <= ZSTD_SKIPPABLE_MAGIC_MAX) {
      if (buffer.length - offset < 8) return { frames, tornStart: start };
      const end = offset + 8 + buffer.readUInt32LE(offset + 4);
      if (end > buffer.length) return { frames, tornStart: start };
      offset = end;
      continue;
    }
    if (magic !== ZSTD_MAGIC) {
      throw new Error(`corrupt Zstandard session log: invalid frame magic at byte ${offset}`);
    }
    offset += 4;

    if (offset === buffer.length) return { frames, tornStart: start };
    const descriptor = buffer.readUInt8(offset);
    offset += 1;
    if ((descriptor & 0x18) !== 0) {
      throw new Error(
        `corrupt Zstandard session log: reserved frame-header bit at byte ${offset - 1}`,
      );
    }

    const contentSizeFlag = descriptor >>> 6;
    const singleSegment = (descriptor & 0x20) !== 0;
    const checksum = (descriptor & 0x04) !== 0;
    const dictionaryFlag = descriptor & 0x03;
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag;
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag;
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes;
    if (buffer.length - offset < remainingHeaderBytes) return { frames, tornStart: start };
    offset += remainingHeaderBytes;

    for (;;) {
      if (buffer.length - offset < 3) return { frames, tornStart: start };
      const blockHeader = buffer.readUIntLE(offset, 3);
      offset += 3;
      const lastBlock = (blockHeader & 1) !== 0;
      const blockType = (blockHeader >>> 1) & 0x03;
      const blockSize = blockHeader >>> 3;
      if (blockType === 0x03) {
        throw new Error(`corrupt Zstandard session log: reserved block type at byte ${offset - 3}`);
      }
      const payloadBytes = blockType === 0x01 ? 1 : blockSize;
      if (buffer.length - offset < payloadBytes) return { frames, tornStart: start };
      offset += payloadBytes;
      if (lastBlock) break;
    }

    if (checksum) {
      if (buffer.length - offset < 4) return { frames, tornStart: start };
      offset += 4;
    }
    frames.push({ start, end: offset });
  }

  return { frames };
}

/**
 * Decode a DSH session log, which stores concatenated Zstandard frames: one
 * header frame plus one frame per durable append batch. Decode per frame because
 * a whole-buffer one-shot decode can return only the first frame and silently
 * truncate the log.
 */
export function decodeZstdFrames(buffer: Buffer): Buffer {
  const { frames, tornStart } = scanZstdFrames(buffer);
  if (tornStart !== undefined) {
    throw new Error(`incomplete Zstandard session log: torn frame at byte ${tornStart}`);
  }
  return Buffer.concat(
    frames.map(({ start, end }) => zstdDecompressSync(buffer.subarray(start, end))),
  );
}

function readText(path: string): string {
  const bytes = readFileSync(path);
  if (!path.endsWith(".zstd")) return bytes.toString("utf8");
  return decodeZstdFrames(bytes).toString("utf8");
}

function parseLog(path: string): ParsedLog {
  const text = readText(path);
  const lines = text.split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const headerLine = lines.shift();
  if (headerLine === undefined) throw new Error("empty session log");
  const eventLines = lines.filter((line) => line.trim() !== "");
  const events = eventLines.map((line, index) => {
    try {
      return JSON.parse(line) as StoredEvent;
    } catch (error) {
      throw new Error(`invalid event at line ${index + 2}: ${String(error)}`);
    }
  });
  return { headerLine, events };
}

function isLegacyEvent(event: StoredEvent): boolean {
  return event["type"] === RETIRED_EVENT && event["ignorable"] !== true;
}

function legacyEnabled(events: readonly StoredEvent[]): boolean | undefined {
  const last = events.filter(isLegacyEvent).at(-1);
  if (last === undefined) return undefined;
  const enabled = (last["data"] as { enabled?: unknown } | undefined)?.enabled;
  if (typeof enabled !== "boolean") throw new Error("invalid poteto/mode payload");
  return enabled;
}

function lastTitle(events: readonly StoredEvent[]): string | undefined {
  let title: string | undefined;
  for (const event of events) {
    if (event["type"] !== "session/title") continue;
    const candidate = (event["data"] as { title?: unknown } | undefined)?.title;
    if (typeof candidate === "string" && candidate.trim() !== "") title = candidate;
  }
  return title;
}

function encodeLog(path: string, headerLine: string, eventLines: readonly string[]): Buffer {
  const eventText = eventLines.length === 0 ? "" : `${eventLines.join("\n")}\n`;
  if (!path.endsWith(".zstd")) return Buffer.from(`${headerLine}\n${eventText}`, "utf8");
  const headerFrame = zstdCompressSync(Buffer.from(`${headerLine}\n`, "utf8"), ZSTD_CHECKSUM);
  if (eventText === "") return headerFrame;
  const eventFrame = zstdCompressSync(Buffer.from(eventText, "utf8"), ZSTD_CHECKSUM);
  return Buffer.concat([headerFrame, eventFrame]);
}

function nextBackupPath(path: string): string {
  const preferred = `${path}.bak`;
  return existsSync(preferred) ? `${preferred}.${Date.now()}` : preferred;
}

/** Read the repair queue; a missing file is a clean queue. */
export function readRepairQueue(path: string = repairQueuePath()): RepairQueue | undefined {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  try {
    return repairQueueSchema.parse(JSON.parse(text));
  } catch (error) {
    throw new CorruptRepairQueueError(
      `the repair queue at ${path} is invalid: ${describeError(error)}`,
      { cause: error },
    );
  }
}

/** Queue selected Session ids for the next DSH start. */
export function writeRepairQueue(
  sessionIds: readonly string[],
  path: string = repairQueuePath(),
): number {
  const unique = [...new Set(sessionIds.filter((id) => id.trim() !== ""))];
  const queue: RepairQueue = { version: 1, createdAt: Date.now(), sessionIds: unique };
  writeFileAtomically(path, `${JSON.stringify(queue, null, 2)}\n`);
  return unique.length;
}

/** Append selected Session ids without dropping sessions queued earlier. */
export function enqueueRepair(
  sessionIds: readonly string[],
  path: string = repairQueuePath(),
): number {
  const selected = [...new Set(sessionIds.filter((id) => id.trim() !== ""))];
  const existing = readRepairQueue(path)?.sessionIds ?? [];
  writeRepairQueue([...existing, ...selected], path);
  return selected.length;
}

/** Session ids already waiting for the next DSH start. */
export function queuedSessionIds(path: string = repairQueuePath()): ReadonlySet<string> {
  return new Set(readRepairQueue(path)?.sessionIds ?? []);
}

/** Remove the consumed repair queue. */
export function clearRepairQueue(path: string = repairQueuePath()): void {
  rmSync(path, { force: true });
}

/** Absolute path of the repair queue for one DSH home. */
export function repairQueuePath(dshHome?: string): string {
  return pstackHomePaths(dshHome).repair;
}

/** Scan stored logs for the retired event without writing anything. */
export function scanLegacySessions(sources: readonly StoredSessionRef[]): MaintenanceScanResult {
  const sessions: LegacySessionInfo[] = [];
  const failures: MaintenanceFailure[] = [];
  for (const source of sources) {
    try {
      const parsed = parseLog(source.logPath);
      const enabled = legacyEnabled(parsed.events);
      if (enabled === undefined) continue;
      sessions.push({
        sessionId: source.sessionId,
        workspace: source.workspace ?? "",
        title: lastTitle(parsed.events) ?? source.sessionId,
        enabled,
        eventCount: parsed.events.length,
      });
    } catch (error) {
      failures.push({
        sessionId: source.sessionId,
        message: describeError(error),
      });
    }
  }
  sessions.sort(
    (left, right) =>
      left.workspace.localeCompare(right.workspace) ||
      left.title.localeCompare(right.title) ||
      left.sessionId.localeCompare(right.sessionId),
  );
  return { sessions, failures };
}

/**
 * Rewrite one legacy log and seed the storageDomain sidecar. The caller
 * validates the rewritten log through the persistence service and calls
 * {@link restoreLegacySession} when validation fails.
 */
export async function repairLegacySession(
  source: StoredSessionRef,
  table: PotetoModeTable,
): Promise<LegacyRepairResult> {
  const parsed = parseLog(source.logPath);
  const enabled = legacyEnabled(parsed.events);
  if (enabled === undefined) return { changed: false };

  const previousRecord = table.get(source.sessionId);
  const backupPath = nextBackupPath(source.logPath);
  copyFileSync(source.logPath, backupPath);
  // A sidecar record written after the legacy log is the user's current
  // choice; only seed the sidecar on a first migration.
  if (previousRecord === undefined) await table.put(source.sessionId, { enabled });
  try {
    const repaired = parsed.events.map((event) =>
      isLegacyEvent(event) ? { ...event, ignorable: true } : event,
    );
    writeFileAtomically(
      source.logPath,
      encodeLog(
        source.logPath,
        parsed.headerLine,
        repaired.map((event) => JSON.stringify(event)),
      ),
    );
  } catch (error) {
    await restoreSidecar(table, source.sessionId, previousRecord);
    throw error;
  }
  return { changed: true, backupPath, previousRecord };
}

/** Host capabilities needed to execute one queued repair run. */
export interface RepairQueueRunner {
  readonly table: PotetoModeTable;
  openRead(sessionId: string): Promise<{
    read(): Promise<unknown>;
    close(): Promise<void>;
  }>;
  isLive?(sessionId: string): boolean;
}

/**
 * Repair every queued Session in place. The caller owns queue cleanup; this
 * function only reports per-Session outcomes.
 */
export async function executeRepairQueue(
  queue: RepairQueue,
  sources: readonly StoredSessionRef[],
  runner: RepairQueueRunner,
): Promise<RepairOutcome> {
  const ids = [...new Set(queue.sessionIds)];
  const byId = new Map(sources.map((source) => [source.sessionId, source]));
  const failed: { sessionId: string; message: string }[] = [];
  let repaired = 0;
  for (const sessionId of ids) {
    const source = byId.get(sessionId);
    if (source === undefined) {
      failed.push({ sessionId, message: "session not found" });
      continue;
    }
    if (runner.isLive?.(sessionId) === true) {
      failed.push({ sessionId, message: "session is live" });
      continue;
    }
    let result: LegacyRepairResult | undefined;
    try {
      result = await repairLegacySession(source, runner.table);
      if (result.changed) {
        const handle = await runner.openRead(sessionId);
        try {
          await handle.read();
        } finally {
          await handle.close();
        }
      }
      if (result.changed) repaired += 1;
    } catch (error) {
      if (result?.changed === true) {
        try {
          await restoreLegacySession(source, runner.table, result);
        } catch {
          // Keep the original repair failure; the backup remains on disk.
        }
      }
      failed.push({ sessionId, message: describeError(error) });
    }
  }
  return { repaired, failed };
}

/** Restore the log and sidecar after a failed post-write validation. */
export async function restoreLegacySession(
  source: StoredSessionRef,
  table: PotetoModeTable,
  result: LegacyRepairResult,
): Promise<void> {
  if (result.backupPath !== undefined && existsSync(result.backupPath)) {
    writeFileAtomically(source.logPath, readFileSync(result.backupPath));
  }
  await restoreSidecar(table, source.sessionId, result.previousRecord);
}

async function restoreSidecar(
  table: PotetoModeTable,
  sessionId: string,
  previous: { readonly enabled: boolean } | undefined,
): Promise<void> {
  if (previous === undefined) await table.delete(sessionId);
  else await table.put(sessionId, previous);
}
