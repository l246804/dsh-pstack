import { reportCliError } from "./error.ts";
import { parseOptions } from "../../../scripts/lib/cli.ts";
import { parseList, requiredArg, variantArg, workerScope } from "../shared/args.ts";
import { DEFAULT_CONFIG_FILE } from "../shared/paths.ts";
import { readConfig } from "../config/config.ts";
import { loadScenario, listScenarioIdsFor } from "../scenario/scenarios.ts";
import { environmentMatrix } from "../scenario/environments.ts";
import { prepareWorkers } from "../worker/prepare.ts";

async function main(): Promise<void> {
  const args = parseOptions({
    ...workerScope,
    port: { type: "string" },
    reset: { type: "boolean" },
    scenarios: { type: "string" },
    list: { type: "boolean" },
  });
  const variant = variantArg(args.variant);
  const environment = requiredArg("--environment", args.environment);
  environmentMatrix(environment);
  if (args.list) {
    console.log(listScenarioIdsFor(variant, environment).join("\n"));
    return;
  }
  const scenarios = parseList(args.scenarios ?? "").map(loadScenario);
  const workers = await prepareWorkers({
    variant,
    environment,
    config: await readConfig(DEFAULT_CONFIG_FILE),
    scenarios,
    port: args.port === undefined ? undefined : Number(args.port),
    reset: args.reset,
  });
  for (const { worker, url } of workers)
    console.log(
      `[prepare] ${worker.variant}/${worker.environmentId}/${worker.id} url=${url}\n  workspace=${worker.workspaceRoot} (${worker.containerWorkspace})\n  home=${worker.home} (${worker.containerHome})`,
    );
}
main().catch((error: unknown) => reportCliError("prepare", error));
