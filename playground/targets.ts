/**
 * Targets for the dsh-pstack playground.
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
import type { PatchRow, Target } from "dsh-web-profile-playground";

/** Packed root plugin produced by scripts/pack-plugin.ts, relative to the config directory. */
const PLUGIN_TARBALL = "./vendor/dsh-pstack.tgz";

export interface RoleRoute {
  readonly provider: string;
  readonly model: string;
  readonly effort?: string;
}

const isWsl =
  process.platform === "linux" &&
  (process.env.WSL_DISTRO_NAME !== undefined || process.env.WSL_INTEROP !== undefined);

/** Runtime settings shared with playground.config.ts; host networking keeps a local gateway reachable. */
export const runtime = {
  containerCommand: (process.env.PLAYGROUND_CONTAINER_COMMAND ?? "docker")
    .split(/\s+/)
    .filter(Boolean),
  stateDir: ".dsh-playground",
  networkMode: process.platform === "linux" && !isWsl ? ("host" as const) : ("bridge" as const),
  publicHost: process.env.PLAYGROUND_PUBLIC_HOST ?? "127.0.0.1",
};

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
      `playground targets: cannot parse host web profile patch ${HOST_PATCH_FILE}: ${reason}`,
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
    `playground targets: provider "${provider}" is not offered by the host web profile patch ${HOST_PATCH_FILE} (offered: ${[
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
    `playground targets: route ${mainProvider}/${mainModel} is not offered by the worker profile (models: ${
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
        `playground targets: PLAYGROUND_ALT_MODEL_ID "${requested}" is not another offered model route (offered: ${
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
      "playground targets: no second model route is available; add another model to the host web profile patch or set PLAYGROUND_ALT_MODEL_ID",
    );
  }
  return altRoute;
}

/** Env names the copied provider rows read; only variables set on the host reach the worker. */
function providerEnv(): Record<string, string> {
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

function modelPatchRows(): PatchRow[] {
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

/** The unattended permission preset scenario workers run with. */
export function unattendedPermission(sandbox: "workspace-write" | "danger-full-access"): PatchRow {
  return {
    id: "permission",
    name: "@deepseek-ai/dsh-permission-presets",
    config: {
      presets: { unattended: { sandbox, approval: "never" } },
      defaultPreset: "unattended",
    },
  };
}

const commonRows: PatchRow[] = [
  { id: "locale", name: "@deepseek-ai/dsh-client-locale", config: { preference: "zh" } },
];

/** Scenario permission baseline matching the pre-migration runner: unattended + approval never. */
const scenarioPermissionRows: PatchRow[] = [
  { id: "approval", name: "@deepseek-ai/dsh-user-approval", config: { policy: "never" } },
  unattendedPermission("workspace-write"),
];

export interface PstackSettingsSeed {
  potetoDefault?: boolean;
  potetoCheckpoint?: { contextPercent: number; triggerTurns: number; repeatTurns: number };
  potetoCheckpointPrompt?: string;
  restrictSubagentModels?: boolean;
}

/**
 * `$DSH_HOME/pstack/settings.json` seed. Native workers do not load the pstack plugin, so
 * writing `potetoDefault: true` for a shared native/adapted scenario is ignored on native
 * and gives adapted the pre-migration default.
 */
export function pstackSettings(settings: PstackSettingsSeed = {}): Record<string, string> {
  return {
    "pstack/settings.json": `${JSON.stringify({ version: 1, potetoDefault: true, ...settings }, null, 2)}\n`,
  };
}

/** `$DSH_HOME/pstack/models.json` seed; a role that is not listed inherits the parent route. */
export function pstackRoles(
  roles: Record<string, RoleRoute | RoleRoute[]>,
): Record<string, string> {
  const entries = Object.fromEntries(
    Object.entries(roles).map(([role, value]) => [
      role,
      (Array.isArray(value) ? value : [value]).map((route) => ({
        kind: "route",
        provider: route.provider,
        model: route.model,
        ...(route.effort === undefined ? {} : { effort: route.effort }),
      })),
    ]),
  );
  return { "pstack/models.json": `${JSON.stringify({ version: 2, roles: entries }, null, 2)}\n` };
}

export const VARIANTS = ["native", "adapted"] as const;
export type Variant = (typeof VARIANTS)[number];

export interface PlaygroundEnvironment {
  id: string;
  description: string;
  manual: boolean;
  genui: boolean;
}

/** Environment matrix from the pre-migration runner, now expressed as dsh-wpp targets. */
export const environments: readonly PlaygroundEnvironment[] = [
  {
    id: "base",
    description: "默认场景环境，观察原生技能基线或加载插件后的行为。",
    manual: false,
    genui: false,
  },
  {
    id: "render",
    description: "渲染对照环境，额外加载 @changfenhuang/dsh-genui 验证内嵌播放与富媒体呈现。",
    manual: false,
    genui: true,
  },
  {
    id: "preview",
    description: "手动预览环境，沿用 DSH 默认权限预设。",
    manual: true,
    genui: false,
  },
  {
    id: "ui",
    description: "Agent 临时 UI 检查环境，沿用 DSH 默认权限预设。",
    manual: true,
    genui: false,
  },
];

export const GENUI_TARBALL = "./vendor/changfenhuang-dsh-genui-0.23.1.tgz";
const CONTAINER_NATIVE_SKILLS = "/dsh/pstack-native/skills";

/** Map the pre-migration (variant, environment) pair to the dsh-wpp target name. */
export function targetNameFor(variant: Variant, environment: string): string {
  const matrix = environments.find((entry) => entry.id === environment);
  if (!matrix)
    throw new Error(
      `unknown playground environment "${environment}" (known: ${environments.map((e) => e.id).join(", ")})`,
    );
  if (matrix.manual) {
    if (variant !== "adapted") throw new Error(`${environment} only supports variant adapted`);
    return environment;
  }
  return environment === "base" ? variant : `${variant}-${environment}`;
}

const modelRows = modelPatchRows();

const nativeSkillPatch: PatchRow[] = [
  {
    insert: [
      {
        id: "pstack-native-skills",
        name: "@deepseek-ai/dsh-skill-filesystem",
        config: {
          providerName: "pstack-native",
          includeDefaultRoots: false,
          watch: false,
          bundledSkillDir: CONTAINER_NATIVE_SKILLS,
        },
      },
    ],
  },
];

function nativeSeed(genui: boolean): Target {
  return {
    env: providerEnv(),
    mounts: [{ source: "../native/pstack", target: "/dsh/pstack-native", readonly: true }],
    profile: {
      ...(genui ? { packages: [GENUI_TARBALL] } : {}),
      patch: [...modelRows, ...commonRows, ...scenarioPermissionRows, ...nativeSkillPatch],
    },
  };
}

function adaptedScenarioSeed(genui: boolean): Target {
  return {
    env: providerEnv(),
    profile: {
      packages: genui ? [PLUGIN_TARBALL, GENUI_TARBALL] : [PLUGIN_TARBALL],
      patch: [...modelRows, ...commonRows, ...scenarioPermissionRows],
    },
  };
}

function adaptedManualSeed(): Target {
  return {
    env: providerEnv(),
    profile: {
      packages: [PLUGIN_TARBALL],
      // Manual preview and ad-hoc UI checks keep DSH default permission presets and page approvals.
      patch: [...modelRows, ...commonRows],
    },
  };
}

export const targets = {
  /** Native pstack skills from native/pstack (Poteto off), without the dsh-pstack plugin. */
  native: nativeSeed(false),
  /** Native baseline with @changfenhuang/dsh-genui installed (old native/render). */
  "native-render": nativeSeed(true),
  /** Installed dsh-pstack plugin; Poteto default is set per scenario (old adapted/base). */
  adapted: adaptedScenarioSeed(false),
  /** Installed dsh-pstack plugin with @changfenhuang/dsh-genui. */
  "adapted-render": adaptedScenarioSeed(true),
  /** Manual preview of the adapted plugin with DSH default permissions. */
  preview: adaptedManualSeed(),
  /** Agent ad-hoc UI verification worker with DSH default permissions. */
  ui: adaptedManualSeed(),
} satisfies Record<string, Target>;
