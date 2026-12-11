import { reportCliError } from "./error.ts";
import { parseOptions } from "../../../scripts/lib/cli.ts";
import { requiredArg, variantArg, workerArg, workerScope } from "../shared/args.ts";
import { DEFAULT_CONFIG_FILE } from "../shared/paths.ts";
import { readConfig } from "../config/config.ts";
import { loadScenario } from "../scenario/scenarios.ts";
import { runScenario } from "../execution/scenario.ts";

async function main(): Promise<void> {
  const args = parseOptions({
    ...workerScope,
    worker: { type: "string" },
    scenario: { type: "string" },
  });
  const record = runScenario({
    variant: variantArg(args.variant),
    environment: requiredArg("--environment", args.environment),
    worker: workerArg(args.worker),
    scenario: loadScenario(requiredArg("--scenario", args.scenario)),
    config: await readConfig(DEFAULT_CONFIG_FILE),
  });
  console.log(
    `[run-scenario] ${record.scenarioId} ${record.variant} ${record.environment.matrix.id} ${record.status}`,
  );
  console.log(`[run-scenario] record=${record.artifacts.recordFile}`);
  for (const session of record.sessions) {
    console.log(
      `[run-scenario] session ${session.sessionId} file=${session.sessionFile} turns=${session.userTexts.length}`,
    );
  }
  for (const session of record.sessions) {
    for (const answer of session.autoAnswers) {
      console.log(`[run-scenario] auto-answered "${answer.question}" -> ${answer.answer}`);
    }
  }
  for (const failure of record.mechanicalFailures) {
    console.log(`[run-scenario] mechanical failure: ${failure}`);
  }
  if (record.blockedReason !== undefined) {
    console.log(`[run-scenario] blocked: ${record.blockedReason}`);
  }
  console.log(
    "[run-scenario] assess the rubric and record the conclusion in results/<scenario>/result.md",
  );
  process.exitCode = record.status === "completed" ? 0 : record.status === "blocked" ? 2 : 1;
}
main().catch((error: unknown) => reportCliError("run-scenario", error));
