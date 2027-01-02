/**
 * Worker model routes derived from the host web profile patch.
 *
 * dsh-web-profile-playground has no provider abstraction: a worker gets its model routes
 * from profile patch rows plus env values. The rows below mirror the host web profile
 * patch (`~/.dsh/profiles/web/cordis.patch.yml`, `PLAYGROUND_HOST_PATCH`, or
 * `config.local.ts`), so no gateway address or credential lives in this file.
 * Environment variables override `config.local.ts`, which overrides host defaults.
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { load as yamlLoad } from "js-yaml";
import type { PatchRow } from "dsh-web-profile-playground";

import { localConfig, type RoleRoute } from "./local-config.ts";
import { runtime } from "./runtime.ts";

interface HostRow {
  id?: string;
  name?: string;
  config?: Record<string, unknown>;
}

interface PiModel {
  id: string;
  reasoningEfforts?: Record<string, string | null>;
}

interface PiProvider {
  apiKeyEnv?: string;
  baseURL?: string;
  models?: PiModel[];
}

interface HostDefaultModel {
  provider?: string;
  model?: string;
  reasoningEffort?: string;
}

const hostPatchFile =
  process.env.PLAYGROUND_HOST_PATCH ??
  localConfig.hostPatch ??
  join(homedir(), ".dsh", "profiles", "web", "cordis.patch.yml");

function readHostRows(): HostRow[] {
  if (!existsSync(hostPatchFile)) return [];
  try {
    const parsed: unknown = yamlLoad(readFileSync(hostPatchFile, "utf8"));
    return Array.isArray(parsed)
      ? parsed.filter(
          (row): row is HostRow => typeof row === "object" && row !== null && !Array.isArray(row),
        )
      : [];
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`playground host-profile: cannot parse ${hostPatchFile}: ${reason}`, {
      cause: error,
    });
  }
}

const hostRows = readHostRows();
const hostConfig = (id: string): Record<string, unknown> | undefined =>
  hostRows.find((row) => row.id === id || row.name === id)?.config;

const piProviders = (hostConfig("llm-pi-ai")?.["providers"] ?? {}) as Record<string, PiProvider>;

/** Bridge containers reach the host through host.docker.internal, not loopback. */
function bridgeURL(value: string): string {
  if (runtime.networkMode !== "bridge") return value;
  try {
    const url = new URL(value);
    if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") return value;
    url.hostname = "host.docker.internal";
    return url.toString();
  } catch {
    return value;
  }
}

function modelIds(provider: string): string[] {
  const piModels = piProviders[provider]?.models;
  if (piModels !== undefined) return piModels.map((model) => model.id);
  if (provider !== "deepseek-official" && provider !== "deepseek-account") return [];
  const hostModels = hostConfig(
    provider === "deepseek-official" ? "llm-deepseek" : "llm-deepseek-account",
  )?.["models"];
  if (!Array.isArray(hostModels)) return ["deepseek-flash", "deepseek-v4-pro"];
  return hostModels.flatMap((model) => {
    const id = (model as { id?: unknown }).id;
    return typeof id === "string" ? [id] : [];
  });
}

function piModelEffort(provider: string, model: string): string | undefined {
  const efforts = Object.keys(
    piProviders[provider]?.models?.find((entry) => entry.id === model)?.reasoningEfforts ?? {},
  );
  return efforts.includes("low") ? "low" : efforts[0];
}

function offeredRoutes(): RoleRoute[] {
  const routes: RoleRoute[] = Object.entries(piProviders).flatMap(([provider, entry]) =>
    (entry.models ?? []).map((model) => {
      const effort = piModelEffort(provider, model.id);
      return { provider, model: model.id, ...(effort === undefined ? {} : { effort }) };
    }),
  );
  for (const provider of ["deepseek-official", "deepseek-account"]) {
    if (provider === "deepseek-account" && hostConfig("llm-deepseek-account") === undefined)
      continue;
    for (const model of modelIds(provider)) routes.push({ provider, model });
  }
  return routes;
}

const routes = offeredRoutes();

function routeLabel(route: RoleRoute): string {
  return `${route.provider}/${route.model}`;
}

function resolveMainRoute(): RoleRoute {
  const hostDefault = hostConfig("agent-default-model") as HostDefaultModel | undefined;
  const configured = localConfig.model;
  const provider =
    process.env.PLAYGROUND_MODEL_PROVIDER ??
    configured?.provider ??
    hostDefault?.provider ??
    "deepseek-official";
  const configApplies = configured !== undefined && configured.provider === provider;
  const hostApplies = hostDefault?.provider === provider;
  const model =
    process.env.PLAYGROUND_MODEL_ID ??
    (configApplies ? configured.model : undefined) ??
    (hostApplies ? hostDefault?.model : undefined) ??
    modelIds(provider)[0];
  if (model === undefined) {
    throw new Error(
      `playground host-profile: provider "${provider}" is not offered by ${hostPatchFile} (offered: ${[
        ...Object.keys(piProviders),
        "deepseek-official",
        "deepseek-account",
      ].join(", ")}); set PLAYGROUND_MODEL_PROVIDER to an offered provider`,
    );
  }
  if (!routes.some((route) => route.provider === provider && route.model === model)) {
    throw new Error(
      `playground host-profile: route ${provider}/${model} is not offered by the worker profile (models: ${
        modelIds(provider).join(", ") || "none"
      }); set PLAYGROUND_MODEL_ID to an offered model`,
    );
  }
  const effort =
    process.env.PLAYGROUND_MODEL_EFFORT ??
    (configApplies ? configured.effort : undefined) ??
    (hostApplies ? hostDefault?.reasoningEffort : undefined) ??
    "low";
  return { provider, model, ...(effort === "" ? {} : { effort }) };
}

export const mainRoute = resolveMainRoute();

function localAltRoute(route: RoleRoute): RoleRoute {
  const offered = routes.find(
    (entry) => entry.provider === route.provider && entry.model === route.model,
  );
  if (offered === undefined) {
    throw new Error(
      `playground host-profile: local altModel ${routeLabel(route)} is not offered by the worker profile (offered: ${
        routes.map(routeLabel).join(", ") || "none"
      })`,
    );
  }
  const effort = route.effort ?? offered.effort;
  return {
    provider: route.provider,
    model: route.model,
    ...(effort === undefined ? {} : { effort }),
  };
}

function selectSecondRoute(): RoleRoute | undefined {
  const requested = process.env.PLAYGROUND_ALT_MODEL_ID;
  if (requested === undefined && localConfig.altModel !== undefined) {
    return localAltRoute(localConfig.altModel);
  }
  const distinct = routes.filter(
    (route) => route.provider !== mainRoute.provider || route.model !== mainRoute.model,
  );
  const picked =
    requested === undefined
      ? (distinct.find((route) => route.provider === mainRoute.provider) ?? distinct[0])
      : distinct.find((route) => route.model === requested || routeLabel(route) === requested);
  if (picked !== undefined) return picked;
  if (requested !== undefined) {
    throw new Error(
      `playground host-profile: PLAYGROUND_ALT_MODEL_ID "${requested}" is not another offered model route (offered: ${
        distinct.map(routeLabel).join(", ") || "none"
      })`,
    );
  }
  return undefined;
}

const altRoute = selectSecondRoute();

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
  for (const provider of Object.values(piProviders)) {
    if (provider.apiKeyEnv !== undefined) names.add(provider.apiKeyEnv);
  }
  for (const id of ["llm-deepseek", "llm-deepseek-account"]) {
    const name = hostConfig(id)?.["apiKeyEnv"];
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
  if (Object.keys(piProviders).length > 0) {
    const providers = Object.fromEntries(
      Object.entries(piProviders).map(([name, provider]) => [
        name,
        provider.baseURL === undefined
          ? provider
          : { ...provider, baseURL: bridgeURL(provider.baseURL) },
      ]),
    );
    rows.push({ id: "llm-pi-ai", name: "@deepseek-ai/dsh-llm-pi-ai", config: { providers } });
  }
  for (const [id, name] of [
    ["llm-deepseek", "@deepseek-ai/dsh-llm-deepseek-api-key"],
    ["llm-deepseek-account", "@deepseek-ai/dsh-llm-deepseek-account"],
  ] as const) {
    const config = hostConfig(id);
    if (config !== undefined) rows.push({ id, name, config });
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
