#!/usr/bin/env node
// Prepare scenario or manual workers through dsh-web-profile-playground while keeping the original CLI flags.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import {
  loadPlaygroundConfig,
  loadScenarios,
  prepareWorker,
  UsageError,
} from "dsh-web-profile-playground";
import { parseOptions } from "../../scripts/lib/cli.ts";
import { parsePort, parseScenarioIds, resolvePrepareSelection } from "./lib/worker-plan.ts";

const repoRoot = resolve(import.meta.dirname, "..", "..");
const configFile = resolve(repoRoot, "playground", "playground.config.ts");

const args = parseOptions({
  variant: { type: "string", default: "adapted" },
  environment: { type: "string" },
  scenarios: { type: "string" },
  scenario: { type: "string" },
  list: { type: "boolean", default: false },
  reset: { type: "boolean", default: false },
  reuse: { type: "boolean", default: false },
  port: { type: "string" },
  "skip-pack": { type: "boolean", default: false },
  json: { type: "boolean", default: false },
});

function ensurePacked(skip: boolean): void {
  if (skip || process.env.PLAYGROUND_SKIP_PACK === "1") return;
  const result = spawnSync("pnpm", ["exec", "vp", "run", "playground:pack"], {
    cwd: repoRoot,
    stdio: "inherit",
  });
  if (result.status !== 0) throw new Error("pack-plugin failed; run `vp run build` first");
}

try {
  const config = await loadPlaygroundConfig({ configFile });
  const available = await loadScenarios(config);
  const variant = args.variant ?? "adapted";
  const scenarioIds = [...parseScenarioIds(args.scenarios), ...parseScenarioIds(args.scenario)];
  const uniqueIds = [...new Set(scenarioIds)];
  // Default environment: base for scenarios/list, preview for bare manual invocations on adapted.
  const environment =
    args.environment ??
    (uniqueIds.length > 0 || args.list ? "base" : variant === "adapted" ? "preview" : "base");
  const selection = resolvePrepareSelection({
    variant,
    environment,
    scenarioIds: uniqueIds,
    list: args.list ?? false,
    available,
  });

  if (selection.listIds.length > 0 || args.list) {
    for (const id of selection.listIds) console.log(id);
    process.exit(0);
  }
  const port = parsePort(args.port);
  if (
    selection.target.startsWith("adapted") ||
    selection.target === "preview" ||
    selection.target === "ui"
  ) {
    ensurePacked(args["skip-pack"] ?? false);
  }

  const entries = selection.manual
    ? [{ scenario: null, scenarioId: null as string | null }]
    : selection.scenarios.map((scenario) => ({ scenario, scenarioId: scenario.id }));
  const results = [];
  for (const [index, entry] of entries.entries()) {
    const hostPort = port === undefined ? undefined : port + index;
    try {
      const prepared = await prepareWorker({
        config,
        target: selection.target,
        ...(entry.scenario === null ? {} : { scenario: entry.scenario }),
        reset: args.reset ?? false,
        reuse: (args.reuse ?? false) && selection.manual,
        ...(hostPort === undefined ? {} : { hostPort }),
      });
      const item = {
        target: selection.target,
        environment,
        variant,
        scenario: entry.scenarioId,
        url: prepared.url,
        reused: prepared.reused ?? false,
        workspace: prepared.paths.workspace,
        dshHome: prepared.paths.dshHome,
        home: prepared.paths.home,
        stateFile: prepared.paths.stateFile,
        ...(prepared.archiveDir === undefined ? {} : { archiveDir: prepared.archiveDir }),
        warnings: prepared.warnings,
      };
      results.push(item);
      if (!args.json) {
        const label = entry.scenarioId
          ? `${selection.target}/${entry.scenarioId}`
          : `${selection.target} (manual ${environment})`;
        console.log(`[prepare] ${label}${prepared.reused ? " (reused)" : ""} url=${prepared.url}`);
        console.log(`  workspace=${prepared.paths.workspace}`);
        console.log(`  dshHome=${prepared.paths.dshHome} home=${prepared.paths.home}`);
        for (const warning of prepared.warnings) console.log(`  warning: ${warning}`);
      }
    } catch (error) {
      if (error instanceof UsageError) {
        throw new Error(
          `${error.message}; review existing evidence and rerun with --reset to rebuild`,
          { cause: error },
        );
      }
      throw error;
    }
  }
  if (args.json)
    console.log(
      JSON.stringify({ ok: true, target: selection.target, environment, workers: results }),
    );
} catch (error) {
  console.error(`prepare: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
