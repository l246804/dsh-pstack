import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { Assertion, BehaviorScenario, RunSessionFacts, TestTarget } from "../types.ts";

/** Resolve an artifact path inside the workspace, or null when it escapes. */
function resolveInWorkspace(workspace: string, relative: string): string | null {
  const target = resolve(workspace, relative);
  return target === workspace || target.startsWith(`${workspace}/`) ? target : null;
}

function directoryHasFiles(directory: string): boolean {
  return readdirSync(directory, { recursive: true, withFileTypes: true }).some((entry) =>
    entry.isFile(),
  );
}

function artifactFailure(assertion: Extract<Assertion, { path: string }>, workspace: string) {
  const { path, kind } = assertion;
  const target = resolveInWorkspace(workspace, path);
  if (target === null) return `artifact escapes workspace: ${path}`;
  const exists = existsSync(target);
  if (kind === "artifact-absent") return exists ? `unexpected artifact: ${path}` : undefined;
  if (kind === "artifact-dir-nonempty") {
    if (!exists || !statSync(target).isDirectory()) return `missing artifact directory: ${path}`;
    if (!directoryHasFiles(target)) return `artifact directory has no files: ${path}`;
    return;
  }
  if (!exists) return `missing artifact: ${path}`;
  if (kind === "artifact-contains" && !readFileSync(target, "utf8").includes(assertion.text))
    return `artifact ${path} lacks ${JSON.stringify(assertion.text)}`;
  if (kind === "artifact-not-contains" && readFileSync(target, "utf8").includes(assertion.text))
    return `artifact ${path} contains forbidden ${JSON.stringify(assertion.text)}`;
}

/**
 * Mechanical checks only: worked files and finished turns. Whether the run achieved its
 * goal, and what the assistant or its tools did, is read from the exported transcript by
 * the analyst, so no assertion depends on the session event schema.
 */
export function evaluateAssertions(
  assertions: Assertion[],
  sessions: readonly RunSessionFacts[],
  workspace: string,
): string[] {
  const failures: string[] = [];
  for (const assertion of assertions) {
    switch (assertion.kind) {
      case "turn-completed": {
        if (sessions.length === 0) failures.push("the scenario opened no session");
        for (const session of sessions) {
          if (session.turnEndReason !== "completed") {
            failures.push(
              `session ${session.sessionId}: turn ended with ${session.turnEndReason ?? "no turn/end"}`,
            );
          }
        }
        break;
      }
      case "artifact-contains":
      case "artifact-not-contains":
      case "artifact-exists":
      case "artifact-dir-nonempty":
      case "artifact-absent": {
        const failure = artifactFailure(assertion, workspace);
        if (failure !== undefined) failures.push(failure);
        break;
      }
    }
  }
  return failures;
}

export function assertExpectedEntry(
  sessions: readonly RunSessionFacts[],
  expectedTarget: TestTarget,
  expectedPreset: string,
): string[] {
  const failures: string[] = [];
  for (const session of sessions) {
    if (session.userText !== session.prompt) {
      failures.push(`session ${session.sessionId}: natural-language entry differs`);
    }
    if (session.agentPreset !== expectedPreset) {
      failures.push(`session ${session.sessionId}: expected preset ${expectedPreset}`);
    }
    const route = session.target;
    if (route === null || !route.provider || !route.model || !route.effort) {
      failures.push(`session ${session.sessionId}: actual model route is missing`);
    } else if (
      route.provider !== expectedTarget.provider ||
      route.model !== expectedTarget.model ||
      route.effort !== expectedTarget.effort
    ) {
      failures.push(`session ${session.sessionId}: actual model route differs from testModel`);
    }
  }
  return failures;
}

function expectedWorkspace(workspace: string, sessions: readonly RunSessionFacts[]): string[] {
  return sessions.flatMap((session) =>
    session.workspacePath !== null && session.workspacePath !== workspace
      ? [`session ${session.sessionId} ran in ${session.workspacePath}, expected ${workspace}`]
      : [],
  );
}

/** Mechanical failures from the actual sessions, workspace and configured model route. */
export function mechanicalFailures(input: {
  scenario: BehaviorScenario;
  sessions: readonly RunSessionFacts[];
  workspace: string;
  sessionWorkspace: string;
  expectedTarget: TestTarget;
  expectedPreset: string;
}): string[] {
  return [
    ...evaluateAssertions(input.scenario.assertions, input.sessions, input.workspace),
    ...expectedWorkspace(input.sessionWorkspace, input.sessions),
    ...assertExpectedEntry(input.sessions, input.expectedTarget, input.expectedPreset),
  ];
}
