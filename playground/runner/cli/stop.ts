import { parseOptions } from "../../../scripts/lib/cli.ts";
import { variantArg, workerScope } from "../shared/args.ts";
import { stopWeb } from "../container/index.ts";
import { environmentMatrix } from "../scenario/environments.ts";
import { listWorkers } from "../worker/worker.ts";
import { DEFAULT_CONFIG_FILE as CONFIG_FILE } from "../shared/paths.ts";
import { readRuntimeConfig } from "../config/config.ts";

const args = parseOptions({ ...workerScope, scenario: { type: "string" } });
await readRuntimeConfig(CONFIG_FILE);

const { environment } = args;
if (environment !== undefined) environmentMatrix(environment);
const variant = args.variant === undefined ? undefined : variantArg(args.variant);
for (const paths of listWorkers({
  ...(environment === undefined ? {} : { environmentId: environment }),
  ...(variant === undefined ? {} : { variant }),
})) {
  if (args.scenario !== undefined && args.scenario !== paths.id) continue;
  stopWeb(paths);
  console.log(`[stop] ${paths.variant}/${paths.environmentId}/${paths.id} stopped=true`);
}
