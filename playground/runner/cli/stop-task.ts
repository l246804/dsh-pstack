import { argValue, variantArg } from "../shared/args.ts";
import { workerPaths } from "../worker/worker.ts";
import { stopWorkerTask } from "../execution/stop-task.ts";
import { DEFAULT_CONFIG_FILE as CONFIG_FILE } from "../shared/paths.ts";
import { readRuntimeConfig } from "../config/config.ts";
import { environmentMatrix } from "../scenario/environments.ts";

await readRuntimeConfig(CONFIG_FILE);

const variant = variantArg("stop-task requires --variant native|adapted");
const environment = argValue("--environment");
if (environment === undefined) throw new Error("stop-task requires --environment");
environmentMatrix(environment);
const worker = Number(argValue("--worker") ?? "0");
if (!Number.isInteger(worker) || worker < 0) throw new Error("--worker must be non-negative");
const paths = workerPaths(worker, environment, variant);
stopWorkerTask(paths);
console.log(
  `[stop-task] stopped ${variant}/${environment}/w${worker}; prepare and bootstrap before reuse`,
);
