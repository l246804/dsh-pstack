#!/usr/bin/env node
// Stop scenario or manual workers selected by original --variant/--environment/--scenario filters.
import {
  loadPlaygroundConfig,
  listWorkerStates,
  stopWorker,
  UsageError,
} from "dsh-web-profile-playground";
import { resolve } from "node:path";
import { parseOptions } from "../../scripts/lib/cli.ts";
import { parseScenarioIds, selectWorkersToStop } from "./lib/worker-plan.ts";

const args = parseOptions({
  variant: { type: "string" },
  environment: { type: "string" },
  scenario: { type: "string" },
  scenarios: { type: "string" },
  "scenario-id": { type: "string" },
  target: { type: "string" },
  all: { type: "boolean", default: false },
  json: { type: "boolean", default: false },
});

try {
  const configFile = resolve(import.meta.dirname, "..", "playground.config.ts");
  const config = await loadPlaygroundConfig({ configFile });
  const scenarioIds = [
    ...parseScenarioIds(args.scenarios),
    ...parseScenarioIds(args.scenario),
    ...parseScenarioIds(args["scenario-id"]),
  ];
  const states = listWorkerStates(config.runtime.stateDir);
  const targets = selectWorkersToStop(
    states,
    {
      variant: args.variant,
      environment: args.environment,
      ...(scenarioIds.length > 0 ? { scenarioIds } : {}),
      ...(args.target === undefined ? {} : { target: args.target }),
      all: args.all ?? false,
    },
    config.configFile,
  );

  const stopped = [];
  for (const state of targets) {
    try {
      await stopWorker(config, state.target, state.scenario);
    } catch (error) {
      if (!(error instanceof UsageError)) throw error;
    }
    stopped.push({ target: state.target, scenario: state.scenario });
    if (!args.json)
      console.log(
        `[stop] ${state.target}${state.scenario ? `/${state.scenario}` : ""} stopped=true`,
      );
  }
  if (args.json) console.log(JSON.stringify({ ok: true, stopped }));
} catch (error) {
  console.error(`stop: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
