import { reportCliError } from "./error.ts";
import { parseOptions } from "../../../scripts/lib/cli.ts";
import { requiredArg, variantArg, workerScope } from "../shared/args.ts";
import { DEFAULT_CONFIG_FILE } from "../shared/paths.ts";
import { readConfig } from "../config/config.ts";
import { listScenarioIdsFor } from "../scenario/scenarios.ts";
import { prepareWorkers } from "../worker/prepare.ts";

async function main(): Promise<void> {
  const args = parseOptions({
    ...workerScope,
    port: { type: "string" },
    reset: { type: "boolean" },
    reuse: { type: "boolean" },
  });
  const variant = variantArg(args.variant);
  const environment = requiredArg("--environment", args.environment);
  const workers = await prepareWorkers({
    variant,
    environment,
    config: await readConfig(DEFAULT_CONFIG_FILE),
    scenarioIds: listScenarioIdsFor(variant, environment),
    port: args.port === undefined ? undefined : Number(args.port),
    reset: args.reset,
    reuse: args.reuse,
  });
  for (const { worker, url } of workers)
    console.log(`[prepare] ${worker.variant}/${worker.environmentId}/w${worker.index} url=${url}`);
}
main().catch((error: unknown) => reportCliError("prepare", error));
