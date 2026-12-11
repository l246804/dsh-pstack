import { statSync } from "node:fs";
import { readSessionEvents, listSessionFiles, type SessionFile } from "../storage/sessions.ts";
import {
  activeSubagentCount,
  sessionMatchesPrompt,
  sessionSignature,
} from "../evidence/session-facts.ts";
import { runtimeSettings } from "../config/runtime.ts";
import type { WorkerPaths } from "../worker/worker.ts";
export const POLL_INTERVAL_MS = 2_000;
export const SETTLE_WINDOW_MS = 5_000;
export function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function waitForSettledSession(
  file: string,
  scenarioDeadline: number,
  checkStopped: () => void,
): void {
  const deadline = Math.min(Date.now() + runtimeSettings().turnTimeoutMs, scenarioDeadline);
  let signature = sessionSignature(readSessionEvents(file));
  let stableSince = Date.now();
  while (Date.now() < deadline) {
    checkStopped();
    sleep(POLL_INTERVAL_MS);
    const events = readSessionEvents(file);
    const next = sessionSignature(events);
    if (next !== signature) {
      signature = next;
      stableSince = Date.now();
      continue;
    }
    if (Date.now() - stableSince >= SETTLE_WINDOW_MS) return;
  }
  throw new Error("scenario deadline exceeded while waiting for session to settle");
}

export function waitForSubagentsSettled(
  file: string,
  scenarioDeadline: number,
  checkStopped: () => void,
): void {
  const deadline = Math.min(Date.now() + runtimeSettings().subagentTimeoutMs, scenarioDeadline);
  let signature = sessionSignature(readSessionEvents(file));
  let stableSince = Date.now();
  for (;;) {
    checkStopped();
    if (Date.now() > deadline) throw new Error("subagents did not settle before capture");
    sleep(POLL_INTERVAL_MS);
    const events = readSessionEvents(file);
    const next = sessionSignature(events);
    if (next !== signature) {
      signature = next;
      stableSince = Date.now();
      continue;
    }
    if (activeSubagentCount(events) === 0 && Date.now() - stableSince >= SETTLE_WINDOW_MS) {
      return;
    }
  }
}

export function findMatchingSession(
  paths: WorkerPaths,
  before: Set<string>,
  startedAtMs: number,
  prompt: string,
): SessionFile | null {
  for (const { id, file } of listSessionFiles(paths)) {
    if (before.has(id) && statSync(file).mtimeMs < startedAtMs - 2000) continue;
    const events = readSessionEvents(file);
    const header = events.find((event) => event.type === "session");
    // Only the root session answers a scenario prompt. A delegated child shares the
    // workspace and often echoes the prompt, so matching it would capture the child
    // instead of the orchestrator.
    if (
      header !== undefined &&
      (header.origin === "subagent" || (header.delegationDepth ?? 0) > 0)
    ) {
      continue;
    }
    if (sessionMatchesPrompt(events, prompt, true)) return { id, file };
  }
  return null;
}
