import { parseOptions } from "../../../scripts/lib/cli.ts";
import { variantArg, workerScope } from "../shared/args.ts";
import { stopWeb, webWorkersToStop } from "../container/index.ts";
import { environmentMatrix } from "../scenario/environments.ts";
import { listWorkers, lockWorker } from "../worker/worker.ts";
import { DEFAULT_CONFIG_FILE as CONFIG_FILE } from "../shared/paths.ts";
import { readRuntimeConfig } from "../config/config.ts";

const args = parseOptions({ ...workerScope, scenario: { type: "string" } });
await readRuntimeConfig(CONFIG_FILE);

const { environment } = args;
if (environment !== undefined) environmentMatrix(environment);
const variant = args.variant === undefined ? undefined : variantArg(args.variant);
const workers = listWorkers({
  ...(environment === undefined ? {} : { environmentId: environment }),
  ...(variant === undefined ? {} : { variant }),
}).filter((paths) => args.scenario === undefined || args.scenario === paths.id);
for (const paths of webWorkersToStop(workers)) {
  using _lock = lockWorker(paths);
  stopWeb(paths);
  console.log(`[stop] ${paths.variant}/${paths.environmentId}/${paths.id} stopped=true`);
}
