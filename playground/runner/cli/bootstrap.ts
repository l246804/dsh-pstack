import { reportCliError } from "./error.ts";
import { parseOptions } from "../../../scripts/lib/cli.ts";
import { requiredArg, variantArg, workerArg, workerScope } from "../shared/args.ts";
import { readBrowserConfig } from "../config/config.ts";
import { DEFAULT_CONFIG_FILE } from "../shared/paths.ts";
import { listWorkers, workerPaths, type WorkerPaths } from "../worker/worker.ts";
import { bootstrapWorkers } from "../browser/bootstrap.ts";
import { environmentMatrix } from "../scenario/environments.ts";
import type { Variant } from "../types.ts";
function selectWorkers(
  variant: Variant,
  environment: string,
  all: boolean,
  worker?: string,
): WorkerPaths[] {
  const workers = listWorkers({ environmentId: environment, variant });
  if (all) {
    if (workers.length === 0)
      throw new Error("no prepared workers found; run playground:prepare first");
    return workers;
  }
  if (worker !== undefined) return [workerPaths(workerArg(worker), environment, variant)];
  return [workers[0] ?? workerPaths(0, environment, variant)];
}

async function main(): Promise<void> {
  const args = parseOptions({
    ...workerScope,
    all: { type: "boolean" },
    worker: { type: "string" },
  });
  const variant = variantArg(args.variant);
  const environment = requiredArg("--environment", args.environment);
  environmentMatrix(environment);
  const config = await readBrowserConfig(DEFAULT_CONFIG_FILE);
  const all = args.all ?? false;
  const { alreadyReady, results } = bootstrapWorkers(
    selectWorkers(variant, environment, all, args.worker),
    config.browser,
    all,
  );
  if (alreadyReady) console.log("[bootstrap] environment already ready");
  for (const result of results) {
    console.log(
      `[bootstrap] w${result.paths.index} ${result.failures.length === 0 ? "ready" : "failed"} screenshot=${result.screenshot}`,
    );
    if (result.failures.length > 0)
      console.error(`[bootstrap] ${result.failures.join("; ")}\n${result.body}`);
  }
  process.exitCode = results.some((result) => result.failures.length > 0) ? 1 : 0;
}
main().catch((error: unknown) => reportCliError("bootstrap", error));
