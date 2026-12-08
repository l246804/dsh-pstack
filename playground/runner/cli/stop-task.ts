import { parseOptions } from "../../../scripts/lib/cli.ts";
import { requiredArg, variantArg, workerArg, workerScope } from "../shared/args.ts";
import { workerPaths } from "../worker/worker.ts";
import { stopWorkerTask } from "../execution/stop-task.ts";
import { DEFAULT_CONFIG_FILE as CONFIG_FILE } from "../shared/paths.ts";
import { readRuntimeConfig } from "../config/config.ts";
import { environmentMatrix } from "../scenario/environments.ts";

const args = parseOptions({ ...workerScope, worker: { type: "string" } });
await readRuntimeConfig(CONFIG_FILE);

const variant = variantArg(args.variant);
const environment = requiredArg("--environment", args.environment);
environmentMatrix(environment);
const worker = workerArg(args.worker);
const paths = workerPaths(worker, environment, variant);
stopWorkerTask(paths);
console.log(
  `[stop-task] stopped ${variant}/${environment}/w${worker}; prepare and bootstrap before reuse`,
);
