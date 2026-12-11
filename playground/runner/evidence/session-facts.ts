/**
 * The only module that reads the DSH session event format.
 *
 * Execution needs three facts from the log: which user turn opened the session, whether
 * the turn ended, and which preset and model route ran. Everything else about a run —
 * which tools were called, what the assistant said, whether a skill was loaded — is read
 * by the analyst from the exported transcript (`GET /api/session.markdown?sessionId=`),
 * so a new DSH event type never forces a parser change here.
 */
import type { SessionFacts, TestTarget } from "../types.ts";
import { readSessionEvents, type SessionEvent } from "../storage/sessions.ts";

export interface SessionDigest extends Omit<SessionFacts, "sessionFile" | "autoAnswers"> {
  route: TestTarget | null;
  worker: number;
}

function textOfContent(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (part && typeof part === "object" && (part as { type?: string }).type === "text") {
        return (part as { text?: string }).text ?? "";
      }
      return "";
    })
    .join("");
}

/** User-authored message texts in order, ignoring assistant and system messages. */
export function userMessageTexts(events: SessionEvent[]): string[] {
  const texts: string[] = [];
  for (const event of events) {
    if (event.type !== "user/message") continue;
    const source = event.data?.source as { kind?: string } | undefined;
    if (source?.kind !== "user") continue;
    const text = textOfContent(event.data?.content);
    if (text) texts.push(text);
  }
  return texts;
}

export function firstUserText(events: SessionEvent[]): string {
  return userMessageTexts(events)[0] ?? "";
}

/**
 * Whether a session log answers `prompt`. The first turn opens the session, so its prompt
 * must be the session's first user message. That first message stays fixed on every later
 * turn, so a later turn knows its prompt landed when any user message carries it rather than
 * re-reading the first one and failing forever.
 */
export function sessionMatchesPrompt(
  events: SessionEvent[],
  prompt: string,
  isFirstTurn: boolean,
): boolean {
  if (isFirstTurn) return firstUserText(events).includes(prompt);
  return userMessageTexts(events).some((text) => text.includes(prompt));
}

/** Number of finished turns; the runner uses it to notice a turn that completed. */
export function turnEndCount(events: SessionEvent[]): number {
  return events.filter((event) => event.type === "turn/end").length;
}

export function lastTurnEndReason(events: SessionEvent[]): string | null {
  let reason: string | null = null;
  for (const event of events) {
    if (event.type !== "turn/end") continue;
    const value = (event.data?.reason as { kind?: string } | undefined)?.kind;
    reason = value ?? null;
  }
  return reason;
}

function routeOf(events: SessionEvent[]): TestTarget | null {
  for (const event of events) {
    if (event.type !== "request/header") continue;
    const config = (
      event.data?.header as
        | { config?: { provider?: string; model?: string; reasoningEffort?: string } }
        | undefined
    )?.config;
    if (config?.provider && config.model) {
      return {
        provider: config.provider,
        model: config.model,
        effort: config.reasoningEffort ?? "",
      };
    }
  }
  return null;
}

export function digestEvents(events: SessionEvent[], sessionId: string, worker = 0): SessionDigest {
  let workspacePath: string | null = null;
  let agentPreset: string | null = null;
  for (const event of events) {
    if (event.type === "session") {
      if (typeof event.cwd === "string") workspacePath = event.cwd;
      if (typeof event.agentPreset === "string") agentPreset = event.agentPreset;
      continue;
    }
    if (event.type === "agent-preset/selected") {
      const selected = event.data?.agentPreset;
      if (typeof selected === "string") agentPreset = selected;
    }
  }
  const userTexts = userMessageTexts(events);
  return {
    sessionId,
    workspacePath,
    agentPreset,
    turnEndReason: lastTurnEndReason(events),
    userText: userTexts[0] ?? "",
    userTexts,
    route: routeOf(events),
    worker,
  };
}

export function digestSession(file: string, sessionId: string, worker = 0): SessionDigest {
  const events = readSessionEvents(file);
  if (events.length === 0) throw new Error(`session file has no readable events: ${file}`);
  return digestEvents(events, sessionId, worker);
}

export function sessionFacts(
  digest: SessionDigest,
  file: string,
  autoAnswers: SessionFacts["autoAnswers"],
): SessionFacts {
  return {
    sessionId: digest.sessionId,
    sessionFile: file,
    workspacePath: digest.workspacePath,
    agentPreset: digest.agentPreset,
    turnEndReason: digest.turnEndReason,
    userText: digest.userText,
    userTexts: digest.userTexts,
    autoAnswers,
  };
}

/** Cheap change marker for a live log: event count plus the last event type. */
export function sessionSignature(events: SessionEvent[]): string {
  return `${events.length}:${events.at(-1)?.type ?? "none"}`;
}

/**
 * How many delegated children are still running, read from the parent log. Capture must
 * wait for them, because a child that settles after the main turn starts a follow-up turn.
 */
export function activeSubagentCount(events: SessionEvent[]): number {
  const active = new Set<string>();
  const workflowChildren = new Map<string, Set<string>>();
  for (const event of events) {
    if (event.type === "subagent/catalog") {
      const childId = event.data?.childId;
      if (typeof childId === "string") active.add(childId);
      continue;
    }
    if (event.type === "tool-workflow/agent-start") {
      const data = event.data as { runId?: unknown; childId?: unknown } | undefined;
      if (typeof data?.runId !== "string" || typeof data?.childId !== "string") continue;
      const set = workflowChildren.get(data.runId) ?? new Set<string>();
      set.add(data.childId);
      workflowChildren.set(data.runId, set);
      continue;
    }
    if (event.type === "tool-workflow/run-end") {
      const data = event.data as { runId?: unknown } | undefined;
      if (typeof data?.runId !== "string") continue;
      for (const childId of workflowChildren.get(data.runId) ?? []) active.delete(childId);
      continue;
    }
    if (event.type !== "user/message") continue;
    const source = event.data?.source as { kind?: unknown; senderSessionId?: unknown } | undefined;
    if (source?.kind === "subagent-settled" && typeof source.senderSessionId === "string") {
      active.delete(source.senderSessionId);
    }
  }
  return active.size;
}
