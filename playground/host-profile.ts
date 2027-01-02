/**
 * Worker model routes derived from the host web profile patch.
 *
 * dsh-web-profile-playground has no provider abstraction: a worker gets its model routes
 * from profile patch rows plus env values. The rows below mirror the host web profile
 * patch (`~/.dsh/profiles/web/cordis.patch.yml`, or `PLAYGROUND_HOST_PATCH`), so no
 * gateway address or credential lives in this file. `PLAYGROUND_MODEL_PROVIDER`,
 * `PLAYGROUND_MODEL_ID`, `PLAYGROUND_MODEL_EFFORT` and `PLAYGROUND_ALT_MODEL_ID` select
 * the main and second routes; dsh-wpp loads `playground/.env` before this module runs.
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { load as yamlLoad } from "js-yaml";
import type { PatchRow } from "dsh-web-profile-playground";

import { runtime } from "./runtime.ts";

export interface RoleRoute {
  readonly provider: string;
  readonly model: string;
  readonly effort?: string;
}

interface HostPatchRow {
  id?: string;
  name?: string;
  config?: Record<string, unknown>;
}

interface HostPiModel {
  id: string;
  reasoningEfforts?: Record<string, string | null>;
}

interface HostPiProvider {
  apiKeyEnv?: string;
  api?: string;
  baseURL?: string;
  reasoning?: string;
  models?: HostPiModel[];
}

interface HostAgentDefaultModel {
  provider?: string;
  model?: string;
  reasoningEffort?: string;
}

const HOST_PATCH_FILE =
  process.env.PLAYGROUND_HOST_PATCH ??
  join(homedir(), ".dsh", "profiles", "web", "cordis.patch.yml");

function readHostPatch(): HostPatchRow[] {
  if (!existsSync(HOST_PATCH_FILE)) return [];
  let parsed: unknown;
  try {
    parsed = yamlLoad(readFileSync(HOST_PATCH_FILE, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `playground host-profile: cannot parse host web profile patch ${HOST_PATCH_FILE}: ${reason}`,
      { cause: error },
    );
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (row): row is HostPatchRow => typeof row === "object" && row !== null && !Array.isArray(row),
  );
}

const hostRows = readHostPatch();

function hostRow(id: string): HostPatchRow | undefined {
  return hostRows.find((row) => row.id === id) ?? hostRows.find((row) => row.name === id);
}

/** Bridge containers reach the host through host.docker.internal, not loopback. */
function workerBaseURL(value: string): string {
  if (runtime.networkMode !== "bridge") return value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value;
  }
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") return value;
  url.hostname = "host.docker.internal";
  return url.toString();
}

const piAiProviders: Record<string, HostPiProvider> = Object.fromEntries(
  Object.entries(
    (hostRow("llm-pi-ai")?.config?.["providers"] ?? {}) as Record<string, HostPiProvider>,
  ).map(([name, provider]) => [
    name,
    typeof provider.baseURL === "string"
      ? { ...provider, baseURL: workerBaseURL(provider.baseURL) }
      : provider,
  ]),
);

const officialDeepSeekConfig = hostRow("llm-deepseek")?.config;
const accountDeepSeekConfig = hostRow("llm-deepseek-account")?.config;
const hostDefaultModel = hostRow("agent-default-model")?.config as
  | HostAgentDefaultModel
  | undefined;

/** DSH's built-in DeepSeek catalog, used when neither env nor the host patch names a model. */
const BUILTIN_DEEPSEEK_MODELS = ["deepseek-flash", "deepseek-v4-pro"];

function providerModels(provider: string): string[] {
  const piModels = piAiProviders[provider]?.models;
  if (piModels !== undefined) return piModels.map((model) => model.id);
  if (provider === "deepseek-official" || provider === "deepseek-account") {
    const hostModels = officialDeepSeekConfig?.["models"];
    return Array.isArray(hostModels)
      ? hostModels
          .map((model) => (model as { id?: unknown }).id)
          .filter((id): id is string => typeof id === "string")
      : BUILTIN_DEEPSEEK_MODELS;
  }
  return [];
}

function defaultModel(provider: string): string {
  const [first] = providerModels(provider);
  if (first !== undefined) return first;
  throw new Error(
    `playground host-profile: provider "${provider}" is not offered by the host web profile patch ${HOST_PATCH_FILE} (offered: ${[
      ...Object.keys(piAiProviders),
      "deepseek-official",
      "deepseek-account",
    ].join(", ")}); set PLAYGROUND_MODEL_PROVIDER to an offered provider`,
  );
}

const mainProvider =
  process.env.PLAYGROUND_MODEL_PROVIDER ?? hostDefaultModel?.provider ?? "deepseek-official";
const hostDefaultApplies = mainProvider === hostDefaultModel?.provider;
const mainModel =
  process.env.PLAYGROUND_MODEL_ID ??
  (hostDefaultApplies ? hostDefaultModel?.model : undefined) ??
  defaultModel(mainProvider);
const mainEffort =
  process.env.PLAYGROUND_MODEL_EFFORT ??
  (hostDefaultApplies ? hostDefaultModel?.reasoningEffort : undefined) ??
  "low";

/** The worker's default model route; also the parent route for delegated subagents. */
export const mainRoute: RoleRoute = {
  provider: mainProvider,
  model: mainModel,
  ...(mainEffort === "" ? {} : { effort: mainEffort }),
};

function offeredByProvider(provider: string, model: string): boolean {
  const models = providerModels(provider);
  if (models.length > 0) return models.includes(model);
  return provider === "deepseek-official" || provider === "deepseek-account";
}

if (!offeredByProvider(mainProvider, mainModel)) {
  throw new Error(
    `playground host-profile: route ${mainProvider}/${mainModel} is not offered by the worker profile (models: ${
      providerModels(mainProvider).join(", ") || "none"
    }); set PLAYGROUND_MODEL_ID to an offered model`,
  );
}

/** Effort tiers a pi-ai model offers; DeepSeek routes take provider-level reasoning instead. */
function effortFor(provider: string, model: string): string | undefined {
  const offered = piAiProviders[provider]?.models?.find((entry) => entry.id === model);
  const efforts = Object.keys(offered?.reasoningEfforts ?? {});
  if (efforts.length === 0) return undefined;
  return efforts.includes("low") ? "low" : efforts[0];
}

function secondAvailableRoute(): RoleRoute | undefined {
  const requested = process.env.PLAYGROUND_ALT_MODEL_ID;
  const candidates: RoleRoute[] = Object.entries(piAiProviders).flatMap(([provider, entry]) =>
    (entry.models ?? []).map((model) => ({ provider, model: model.id })),
  );
  for (const provider of ["deepseek-official", "deepseek-account"]) {
    const config =
      provider === "deepseek-official" ? officialDeepSeekConfig : accountDeepSeekConfig;
    if (provider === "deepseek-account" && config === undefined) continue;
    for (const model of providerModels(provider)) candidates.push({ provider, model });
  }
  const distinct = candidates.filter(
    (route) => route.provider !== mainRoute.provider || route.model !== mainRoute.model,
  );
  const picked =
    requested === undefined
      ? (distinct.find((route) => route.provider === mainRoute.provider) ?? distinct[0])
      : distinct.find(
          (route) => route.model === requested || `${route.provider}/${route.model}` === requested,
        );
  if (picked === undefined) {
    if (requested !== undefined) {
      throw new Error(
        `playground host-profile: PLAYGROUND_ALT_MODEL_ID "${requested}" is not another offered model route (offered: ${
          distinct.map((route) => `${route.provider}/${route.model}`).join(", ") || "none"
        })`,
      );
    }
    return undefined;
  }
  const effort = effortFor(picked.provider, picked.model);
  return { ...picked, ...(effort === undefined ? {} : { effort }) };
}

const altRoute = secondAvailableRoute();

/** A second offered route for role and delegation seeds; throws when the profile has only one. */
export function secondRoute(): RoleRoute {
  if (altRoute === undefined) {
    throw new Error(
      "playground host-profile: no second model route is available; add another model to the host web profile patch or set PLAYGROUND_ALT_MODEL_ID",
    );
  }
  return altRoute;
}

/** Env names the copied provider rows read; only variables set on the host reach the worker. */
export function providerEnv(): Record<string, string> {
  const names = new Set<string>();
  for (const provider of Object.values(piAiProviders)) {
    if (typeof provider.apiKeyEnv === "string") names.add(provider.apiKeyEnv);
  }
  for (const config of [officialDeepSeekConfig, accountDeepSeekConfig]) {
    const name = config?.["apiKeyEnv"];
    if (typeof name === "string") names.add(name);
  }
  if (mainRoute.provider === "deepseek-official") names.add("DEEPSEEK_API_KEY");
  return Object.fromEntries(
    [...names]
      .filter((name) => (process.env[name] ?? "") !== "")
      .map((name) => [name, `\${${name}}`] as const),
  );
}

/** Profile patch rows that install the same model providers and default route as the host. */
export function modelPatchRows(): PatchRow[] {
  const rows: PatchRow[] = [];
  if (Object.keys(piAiProviders).length > 0) {
    rows.push({
      id: "llm-pi-ai",
      name: "@deepseek-ai/dsh-llm-pi-ai",
      config: { providers: piAiProviders },
    });
  }
  if (officialDeepSeekConfig !== undefined) {
    rows.push({
      id: "llm-deepseek",
      name: "@deepseek-ai/dsh-llm-deepseek-api-key",
      config: officialDeepSeekConfig,
    });
  }
  if (accountDeepSeekConfig !== undefined) {
    rows.push({
      id: "llm-deepseek-account",
      name: "@deepseek-ai/dsh-llm-deepseek-account",
      config: accountDeepSeekConfig,
    });
  }
  rows.push({
    id: "agent-default-model",
    name: "@deepseek-ai/dsh-agent-default-model",
    config: {
      provider: mainRoute.provider,
      model: mainRoute.model,
      ...(mainRoute.effort === undefined ? {} : { reasoningEffort: mainRoute.effort }),
    },
  });
  return rows;
}
