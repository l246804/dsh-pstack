/**
 * DSH session-log access for the runner.
 *
 * Only this module knows where a session log lives, how it is compressed, and how to ask
 * the Host for a transcript. Everything that interprets events lives in
 * `evidence/session-facts.ts`; analysis-facing text comes from the Host's own Markdown
 * export instead of reading the log format.
 */
import { zstdDecompressSync } from "node:zlib";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { WorkerPaths } from "../worker/worker.ts";
export interface SessionEvent {
  type: string;
  seq?: number;
  time?: number;
  cwd?: string;
  agentPreset?: string;
  /** Provenance on the `session` header: delegated children carry "subagent". */
  origin?: string;
  /** Delegation depth on the `session` header: root is 0, children are 1 or more. */
  delegationDepth?: number;
  parentSession?: string;
  data?: Record<string, unknown>;
}

/** Host route that renders one Session as a Markdown transcript. */
export const SESSION_MARKDOWN_PATH = "/api/session.markdown";

/**
 * Session log filenames across format generations: `session.jsonl`, `session.vN.jsonl`,
 * each optionally zstd-compressed.
 */
const SESSION_LOG_FILENAME = /^session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/;
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd] as const;

function sessionLogText(file: string): string {
  const raw = readFileSync(file);
  const compressed = ZSTD_MAGIC.every((byte, index) => raw[index] === byte);
  return (compressed ? zstdDecompressSync(raw) : raw).toString("utf8");
}

export function readSessionEvents(file: string): SessionEvent[] {
  if (!existsSync(file)) throw new Error(`session log is missing: ${file}`);
  return sessionLogText(file)
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line, index) => {
      try {
        return JSON.parse(line) as SessionEvent;
      } catch (error) {
        throw new Error(
          `invalid session event at line ${index + 1} in ${file}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    });
}

export interface SessionFile {
  id: string;
  file: string;
}

export function listSessionFiles(paths: Pick<WorkerPaths, "home">): SessionFile[] {
  const root = join(paths.home, "sessions");
  if (!existsSync(root)) return [];
  const files: SessionFile[] = [];
  for (const slug of readdirSync(root)) {
    const directory = join(root, slug);
    if (!statSync(directory).isDirectory()) continue;
    for (const id of readdirSync(directory)) {
      const sessionDirectory = join(directory, id);
      if (!statSync(sessionDirectory).isDirectory()) continue;
      const file = readdirSync(sessionDirectory).find((name) => SESSION_LOG_FILENAME.test(name));
      if (file !== undefined) files.push({ id, file: join(sessionDirectory, file) });
    }
  }
  return files;
}

export function latestSessionFile(
  paths: Pick<WorkerPaths, "home">,
  options: { scenarioId?: string; rootOnly?: boolean; startedAt?: string } = {},
): SessionFile | null {
  const files = listSessionFiles(paths).filter((entry) => {
    if (options.scenarioId !== undefined && !entry.file.includes(options.scenarioId)) return false;
    if (options.startedAt !== undefined) {
      const started = Date.parse(options.startedAt);
      if (!Number.isFinite(started) || statSync(entry.file).mtimeMs < started) return false;
    }
    if (!options.rootOnly) return true;
    const header = readSessionEvents(entry.file).find((event) => event.type === "session");
    return header?.origin !== "subagent" && (header?.delegationDepth ?? 0) === 0;
  });
  files.sort((left, right) => statSync(right.file).mtimeMs - statSync(left.file).mtimeMs);
  return files[0] ?? null;
}

/**
 * Read the Host's own Markdown transcript for one Session. This is how an analyst reads a
 * run: the format is the product's, not one this repository invents.
 */
export async function fetchSessionTranscript(
  workerUrl: string,
  sessionId: string,
): Promise<string> {
  const url = new URL(workerUrl);
  url.pathname = SESSION_MARKDOWN_PATH;
  url.searchParams.set("sessionId", sessionId);
  const response = await fetch(url);
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `session transcript export failed: ${response.status} ${response.statusText}${detail === "" ? "" : `: ${detail.slice(0, 200)}`}`,
    );
  }
  return response.text();
}
