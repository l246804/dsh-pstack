import { existsSync } from "node:fs";
import type { BehaviorScenario, BrowserConfig, SessionFacts } from "../types.ts";
import { createBrowserSession, type BrowserSession } from "../browser/session.ts";
import {
  openPage,
  startSession,
  waitForComposer,
  assertStandardPreset,
  sendPrompt,
  answerPendingQuestions,
} from "../browser/page.ts";
import { captureFullPage, captureVerified } from "../browser/capture.ts";
import { digestSession, turnEndCount, type SessionDigest } from "../evidence/session-facts.ts";
import { readSessionEvents, listSessionFiles, type SessionFile } from "../storage/sessions.ts";
import { applyPstackSettingsPatch } from "../worker/home.ts";
import { stopRequestFile, type WorkerPaths } from "../worker/worker.ts";
import {
  findMatchingSession,
  waitForSettledSession,
  waitForSubagentsSettled,
  sleep,
  POLL_INTERVAL_MS,
} from "./session.ts";

interface AttemptInput {
  paths: WorkerPaths;
  scenario: BehaviorScenario;
  url: string;
  screenshotFile: string;
  browser?: BrowserConfig;
  scenarioTimeoutMs: number;
}

/** One session a scenario opened, with the prompt that opened it. */
export interface ScenarioSession {
  digest: SessionDigest;
  file: string;
  prompt: string;
}

function throwIfStopped(paths: WorkerPaths, session: BrowserSession, screenshotFile: string): void {
  if (!existsSync(stopRequestFile(paths))) return;
  try {
    captureFullPage(session, screenshotFile);
  } catch {
    // The stop happened before the page could be captured; the blocked record still remains.
  }
  throw new Error("external stop requested");
}

function validateSteps(scenario: BehaviorScenario): void {
  if (scenario.steps.length === 0) throw new Error(`scenario ${scenario.id} has no steps`);
  if (scenario.steps.every((step) => step.kind !== "prompt")) {
    throw new Error(`scenario ${scenario.id} has no prompt`);
  }
  // The captured page must show the final turn, so the run cannot end on an empty session.
  if (scenario.steps.at(-1)?.kind !== "prompt") {
    throw new Error(`scenario ${scenario.id} must end with a prompt`);
  }
}

export function attemptScenario(input: AttemptInput): {
  sessions: ScenarioSession[];
  answers: SessionFacts["autoAnswers"];
} {
  const {
    paths,
    scenario,
    url,
    screenshotFile,
    browser,
    scenarioTimeoutMs: timeoutOverride,
  } = input;
  validateSteps(scenario);
  const session = createBrowserSession({
    session: `${paths.environmentId}-w${paths.index}`,
    browserDir: paths.browserDir,
    ...(browser === undefined ? {} : { browser }),
  });
  const answers: SessionFacts["autoAnswers"] = [];
  const scenarioDeadline = Date.now() + timeoutOverride;
  // Sessions claimed by this run: a later prompt must not resolve to an earlier session.
  const claimed = new Set(listSessionFiles(paths).map((entry) => entry.id));
  const opened: Array<{ file: SessionFile; prompt: string }> = [];
  try {
    // Settings steps before the first prompt configure the worker before a session opens,
    // so the session seeds the values written here instead of the prepared defaults.
    const firstAction = scenario.steps.findIndex((step) => step.kind !== "pstack-settings");
    for (const step of scenario.steps.slice(0, firstAction)) {
      if (step.kind === "pstack-settings") applyPstackSettingsPatch(paths, step.patch);
    }
    try {
      session.raw(["close", "--all"]);
    } catch {
      // No prior daemon is fine; the open below starts a clean browser either way.
    }
    openPage(session, url);
    startSession(session, scenario.id);
    waitForComposer(session);
    assertStandardPreset(session);

    let current: { file: SessionFile } | null = null;
    let completedTurns = 0;
    let lastPrompt = "";
    for (const step of scenario.steps.slice(firstAction)) {
      if (step.kind === "pstack-settings") {
        applyPstackSettingsPatch(paths, step.patch);
        continue;
      }
      throwIfStopped(paths, session, screenshotFile);
      if (step.kind === "new-session") {
        startSession(session, scenario.id);
        waitForComposer(session);
        assertStandardPreset(session);
        current = null;
        continue;
      }

      lastPrompt = step.prompt;
      const startedAt = Date.now();
      // Baseline is the turn count before this prompt is sent. A fast turn may already
      // be recorded when discovery polls, and it must still count as completed.
      completedTurns =
        current !== null && existsSync(current.file.file)
          ? turnEndCount(readSessionEvents(current.file.file))
          : 0;
      sendPrompt(session, step.prompt);
      for (;;) {
        if (Date.now() > scenarioDeadline) {
          throw new Error(`scenario exceeded ${timeoutOverride} ms without completing`);
        }
        throwIfStopped(paths, session, screenshotFile);
        answerPendingQuestions(session, scenario, answers);
        if (current === null) {
          // The first prompt of a session opens it, so discovery matches on it.
          const match = findMatchingSession(paths, claimed, startedAt, step.prompt);
          if (match) {
            current = { file: match };
            claimed.add(match.id);
            opened.push({ file: match, prompt: step.prompt });
          }
        } else if (!existsSync(current.file.file)) {
          throw new Error("matched session log vanished");
        }
        if (current) {
          const ends = turnEndCount(readSessionEvents(current.file.file));
          if (ends > completedTurns) {
            completedTurns = ends;
            waitForSettledSession(current.file.file, scenarioDeadline, () =>
              throwIfStopped(paths, session, screenshotFile),
            );
            break;
          }
        }
        sleep(POLL_INTERVAL_MS);
      }
    }

    const last = opened.at(-1);
    if (last === undefined) throw new Error("scenario ran no session");
    waitForSubagentsSettled(last.file.file, scenarioDeadline, () =>
      throwIfStopped(paths, session, screenshotFile),
    );
    session.wait(1000);
    captureVerified(session, screenshotFile, lastPrompt);
    return {
      sessions: opened.map((entry) => ({
        digest: digestSession(entry.file.file, entry.file.id, paths.index),
        file: entry.file.file,
        prompt: entry.prompt,
      })),
      answers,
    };
  } finally {
    session.close();
  }
}
