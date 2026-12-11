import { existsSync, statSync } from "node:fs";

import { parseOptions } from "../../../scripts/lib/cli.ts";
import { requiredArg, variantArg, workerArg, workerScope } from "../shared/args.ts";
import { environmentMatrix } from "../scenario/environments.ts";
import { workerPaths } from "../worker/worker.ts";
import { DEFAULT_CONFIG_FILE as CONFIG_FILE } from "../shared/paths.ts";
import { readRuntimeConfig } from "../config/config.ts";
import { readWebUrl } from "../container/index.ts";
import { fetchSessionTranscript, latestSessionFile } from "../storage/sessions.ts";

/**
 * Print the tail of one Session as the Host renders it. The transcript comes from the
 * Host's Markdown export route, so this command never learns the session log format.
 */
const args = parseOptions({
  ...workerScope,
  worker: { type: "string" },
  limit: { type: "string", default: "10" },
  scenario: { type: "string" },
});
await readRuntimeConfig(CONFIG_FILE);
const variant = variantArg(args.variant);
const environment = requiredArg("--environment", args.environment);
environmentMatrix(environment);
const worker = workerArg(args.worker);
const limit = Number(args.limit);
if (!Number.isSafeInteger(limit) || limit < 1)
  throw new Error("--limit must be a positive integer");
const scenario = args.scenario;
const paths = workerPaths(worker, environment, variant);
const session = latestSessionFile(paths, {
  rootOnly: true,
  ...(scenario === undefined ? {} : { scenarioId: scenario }),
});
if (session === null || !existsSync(session.file)) {
  throw new Error(`no session file for ${variant}/${environment}/w${worker}`);
}
if (!existsSync(paths.urlFile)) {
  throw new Error(`worker ${variant}/${environment}/w${worker} is not running`);
}
const transcript = await fetchSessionTranscript(readWebUrl(paths), session.id);
const latestAge = `${Math.max(0, Math.round((Date.now() - statSync(session.file).mtimeMs) / 1000))}s`;
console.log(`[session-tail] ${variant}/${environment}/w${worker} ${session.file}`);
console.log(`[session-tail] latestAge=${latestAge}`);
for (const line of transcript.split("\n").slice(-limit)) {
  console.log(`[session-tail] ${line}`);
}
