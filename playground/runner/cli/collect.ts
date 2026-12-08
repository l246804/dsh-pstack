import { reportCliError } from "./error.ts";
import { parseOptions } from "../../../scripts/lib/cli.ts";
import { parseList, requiredArg, variantArg, workerScope } from "../shared/args.ts";
import { environmentMatrix } from "../scenario/environments.ts";
import { collectWorkerScreenshots } from "../evidence/collect.ts";
import { readBatchMetadata } from "../worker/batch.ts";
import { DEFAULT_CONFIG_FILE as CONFIG_FILE } from "../shared/paths.ts";
import { readRuntimeConfig } from "../config/config.ts";
import { loadScenario, scenarioApplies } from "../scenario/scenarios.ts";

async function main(): Promise<void> {
  const args = parseOptions({ ...workerScope, scenarios: { type: "string" } });
  await readRuntimeConfig(CONFIG_FILE);
  const variant = variantArg(args.variant);
  const environment = requiredArg("--environment", args.environment);
  environmentMatrix(environment);
  const explicit = args.scenarios;
  const selection =
    explicit === undefined
      ? readBatchMetadata(variant, environment)
      : {
          scope: parseList(explicit),
          batchId: undefined,
        };
  const ids = selection.scope;
  if (ids.length === 0) throw new Error("no scenarios selected");
  for (const id of ids) {
    if (!scenarioApplies(loadScenario(id), variant, environment)) {
      throw new Error(`scenario ${id} does not run in ${variant}-${environment}`);
    }
  }
  const { records, files } = collectWorkerScreenshots(variant, environment, ids, selection.batchId);
  for (const record of records)
    console.log(
      `[collect] ${record.scenarioId}: ${record.status}; record=${record.artifacts.recordFile}`,
    );
  for (const file of files) console.log(`[collect] screenshot=${file}`);
  console.log("[collect] update the selected scenarios' result.md after reviewing local evidence");
}

main().catch((error: unknown) => reportCliError("collect", error));
