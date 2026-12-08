import { createBrowserSession } from "../browser/session.ts";
import { parseOptions } from "../../../scripts/lib/cli.ts";
import { variantArg, workerScope } from "../shared/args.ts";
import { stopWeb } from "../container/index.ts";
import { environmentMatrix } from "../scenario/environments.ts";
import { clearBootstrapReady, listWorkers } from "../worker/worker.ts";
import { DEFAULT_CONFIG_FILE as CONFIG_FILE } from "../shared/paths.ts";
import { readRuntimeConfig } from "../config/config.ts";

const args = parseOptions({ ...workerScope });
await readRuntimeConfig(CONFIG_FILE);

const { environment } = args;
if (environment !== undefined) environmentMatrix(environment);
const variant = args.variant === undefined ? undefined : variantArg(args.variant);
for (const paths of listWorkers({
  ...(environment === undefined ? {} : { environmentId: environment }),
  ...(variant === undefined ? {} : { variant }),
})) {
  stopWeb(paths);
  clearBootstrapReady(paths.environmentId, paths.variant);
  console.log(`[stop] ${paths.variant}/${paths.environmentId}/w${paths.index} stopped=true`);
  // UI browsers belong to the inspecting agent, not the scenario runner.
  if (paths.environmentId === "ui") continue;
  try {
    createBrowserSession({
      session: `${paths.variant}-${paths.environmentId}-w${paths.index}`,
      browserDir: paths.browserDir,
    }).raw(["close", "--all"]);
  } catch {
    console.log(
      `[stop] ${paths.variant}/${paths.environmentId}/w${paths.index} no browser to close`,
    );
  }
}
