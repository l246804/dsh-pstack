#!/usr/bin/env node
// Open, rebuild or stop manual preview/ui workers. `open` reuses a healthy running worker or starts one.
import { resolve } from "node:path";
import {
  loadPlaygroundConfig,
  prepareWorker,
  stopWorker,
  UsageError,
} from "dsh-web-profile-playground";
import { parseOptions } from "../../scripts/lib/cli.ts";
import { parsePort, targetNameFor } from "./lib/worker-plan.ts";

const args = parseOptions({
  mode: { type: "string" },
  environment: { type: "string", default: "preview" },
  port: { type: "string" },
  json: { type: "boolean", default: false },
});

const mode = args.mode;
if (mode !== "open" && mode !== "reset" && mode !== "close") {
  console.error("usage: manual.ts --mode open|reset|close [--environment preview|ui] [--port <n>]");
  process.exit(1);
}

try {
  const environment = args.environment ?? "preview";
  const target = targetNameFor("adapted", environment);
  const configFile = resolve(import.meta.dirname, "..", "playground.config.ts");
  const config = await loadPlaygroundConfig({ configFile });
  const port = parsePort(args.port);
  const hostPort = port === undefined ? {} : { hostPort: port };

  if (mode === "close") {
    try {
      await stopWorker(config, target, null);
      console.log(`[stop] ${target} stopped=true`);
      if (args.json) console.log(JSON.stringify({ ok: true, target, stopped: true }));
    } catch (error) {
      if (!(error instanceof UsageError) || !/does not exist/.test(error.message)) throw error;
      console.log(`[stop] ${target} not-found`);
      if (args.json) console.log(JSON.stringify({ ok: true, target, stopped: false }));
    }
  } else {
    let prepared;
    if (mode === "open") {
      try {
        prepared = await prepareWorker({ config, target, reuse: true, ...hostPort });
      } catch (error) {
        if (!(error instanceof UsageError)) throw error;
        // Missing, stopped, or unhealthy worker: rebuild fresh (archives old directory).
        prepared = await prepareWorker({ config, target, reset: true, ...hostPort });
      }
    } else {
      prepared = await prepareWorker({ config, target, reset: true, ...hostPort });
    }
    console.log(`[${mode}] ${target} url=${prepared.url}${prepared.reused ? " (reused)" : ""}`);
    console.log(`  workspace=${prepared.paths.workspace}`);
    console.log(`  dshHome=${prepared.paths.dshHome} home=${prepared.paths.home}`);
    if (prepared.archiveDir !== undefined) console.log(`  archived=${prepared.archiveDir}`);
    for (const warning of prepared.warnings) console.log(`  warning: ${warning}`);
    if (args.json) {
      console.log(
        JSON.stringify({
          ok: true,
          target,
          url: prepared.url,
          reused: prepared.reused ?? false,
          workspace: prepared.paths.workspace,
          dshHome: prepared.paths.dshHome,
          home: prepared.paths.home,
          stateFile: prepared.paths.stateFile,
        }),
      );
    }
  }
} catch (error) {
  console.error(`manual: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
