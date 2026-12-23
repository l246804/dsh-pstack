import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { dump as yamlDump, load as yamlLoad } from "js-yaml";

import type { BehaviorScenario, PlaygroundConfig, ProviderConfig, Variant } from "../types.ts";
import { DEFAULT_CREDENTIALS_FILE } from "../config/config.ts";
import type { ProviderPlan } from "../config/provider.ts";
import { CONTAINER_LAYOUT } from "../container/layout.ts";
import { type NetworkMode } from "../container/spec.ts";
import { profilePatchFile } from "./profile.ts";
import { NATIVE_ROOT } from "../shared/paths.ts";
import type { WorkerPaths } from "./worker.ts";

/** Runner-owned rows whose stale copies are dropped from the retained profile patch. */
const OWNED_PATCH_IDS = new Set([
  "approval",
  "permission",
  "llm-pi-ai",
  "llm-deepseek",
  "llm-deepseek-account",
]);

function homePatchFile(paths: WorkerPaths): string {
  return join(paths.home, "cordis.patch.yml");
}

/** Host network keeps loopback; bridge needs the Docker host gateway. */
function workerBaseURL(value: string, mode: NetworkMode): string {
  if (mode === "host") return value;
  const url = new URL(value);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
    url.hostname = "host.docker.internal";
  }
  return url.toString();
}

/** Translate config providers into the DSH patch rows the worker profile needs. */
function providerRows(
  providers: Record<string, ProviderConfig>,
  networkMode: NetworkMode,
): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  const piAi = Object.entries(providers).filter(
    (entry): entry is [string, Extract<ProviderConfig, { kind: "pi-ai" }>] =>
      entry[1].kind === "pi-ai",
  );
  if (piAi.length > 0) {
    rows.push({
      id: "llm-pi-ai",
      name: "@deepseek-ai/dsh-llm-pi-ai",
      config: {
        providers: Object.fromEntries(
          piAi.map(([name, provider]) => [
            name,
            {
              apiKeyEnv: provider.apiKeyEnv,
              ...(provider.api === undefined ? {} : { api: provider.api }),
              ...(provider.baseURL === undefined
                ? {}
                : { baseURL: workerBaseURL(provider.baseURL, networkMode) }),
              reasoning: provider.reasoning,
              models: provider.models,
            },
          ]),
        ),
      },
    });
  }
  for (const [, provider] of Object.entries(providers)) {
    if (provider.kind === "deepseek-api-key") {
      rows.push({
        id: "llm-deepseek",
        name: "@deepseek-ai/dsh-llm-deepseek-api-key",
        config: {
          apiKeyEnv: provider.apiKeyEnv,
          ...(provider.reasoning === undefined ? {} : { reasoningEffort: provider.reasoning }),
          ...(provider.models === undefined ? {} : { models: provider.models }),
        },
      });
    }
    if (provider.kind === "deepseek-account") {
      rows.push({
        id: "llm-deepseek-account",
        name: "@deepseek-ai/dsh-llm-deepseek-account",
        config: {
          ...(provider.reasoning === undefined ? {} : { reasoningEffort: provider.reasoning }),
          ...(provider.modelOverrides === undefined
            ? {}
            : { modelOverrides: provider.modelOverrides }),
        },
      });
    }
  }
  return rows;
}

export function writeRoleFile(
  paths: WorkerPaths,
  config: Pick<PlaygroundConfig, "roleModels">,
): void {
  const root = join(paths.home, "pstack");
  mkdirSync(root, { recursive: true });
  const roles: Record<
    string,
    Array<{ kind: "route"; provider: string; model: string; effort?: string }>
  > = {};
  for (const [role, value] of Object.entries(config.roleModels ?? {})) {
    const routes = Array.isArray(value) ? value : [value];
    roles[role] = routes.map((route) => ({
      kind: "route",
      provider: route.provider,
      model: route.model,
      ...(route.effort === undefined ? {} : { effort: route.effort }),
    }));
  }
  writeFileSync(join(root, "models.json"), `${JSON.stringify({ version: 2, roles }, null, 2)}\n`);
}

/**
 * Seed the pstack settings file. The poteto workflow is a session toggle whose
 * global default applies to new Sessions. Adapted workers start with it on;
 * native keeps it off.
 */
export function writePstackSettings(
  paths: WorkerPaths,
  potetoDefault: boolean,
  settings?: BehaviorScenario["settings"],
): void {
  const root = join(paths.home, "pstack");
  mkdirSync(root, { recursive: true });
  writeFileSync(
    join(root, "settings.json"),
    `${JSON.stringify({ version: 1, potetoDefault, ...settings }, null, 2)}\n`,
  );
}

export function writeHomePatch(
  paths: WorkerPaths,
  plan: ProviderPlan,
  variant: Variant,
  networkMode: NetworkMode,
  scenario?: Pick<BehaviorScenario, "agentTeamsDefault" | "sandbox">,
): void {
  mkdirSync(paths.home, { recursive: true });
  rmSync(join(paths.home, "AGENTS.md"), { force: true });
  const { agentTeamsDefault, sandbox = "workspace-write" } = scenario ?? {};
  // Manual preview and UI-check workers pass no scenario and keep DSH's stock
  // approval and permission presets. Scenario workers run unattended: reject
  // every approval ask and supply the preset matching the scenario's sandbox.
  const unattendedRows =
    scenario === undefined
      ? []
      : [
          {
            id: "approval",
            name: "@deepseek-ai/dsh-user-approval",
            config: { policy: "never" },
          },
          {
            id: "permission",
            name: "@deepseek-ai/dsh-permission-presets",
            config: {
              presets: { unattended: { sandbox, approval: "never" } },
              defaultPreset: "unattended",
            },
          },
        ];
  const patch: Array<Record<string, unknown>> = [
    // Test stability: the worker serves a built artifact, so live reload must stay off.
    { id: "hmr", disabled: true },
    { id: "client-hmr", disabled: true },
    { id: "locale", config: { preference: "zh" } },
    {
      id: "agent-default-model",
      name: "@deepseek-ai/dsh-agent-default-model",
      config: {
        provider: plan.main.provider,
        model: plan.main.model,
        reasoningEffort: plan.main.effort,
      },
    },
    ...unattendedRows,
    {
      id: "workspace-controller",
      config: { documentsDirectory: CONTAINER_LAYOUT.documents },
    },
    { id: "agent-preset-registry", config: { default: "standard" } },
    ...(agentTeamsDefault === undefined
      ? []
      : [{ id: "agent-team", config: { defaultEnabled: agentTeamsDefault } }]),
    ...providerRows(plan.providers, networkMode),
  ];
  if (variant === "native") {
    patch.push({
      insert: [
        {
          id: "pstack-native-skills",
          name: "@deepseek-ai/dsh-skill-filesystem",
          config: {
            providerName: "pstack-native",
            includeDefaultRoots: false,
            watch: false,
            bundledSkillDir: join(paths.containerNative, "pstack", "skills"),
          },
        },
      ],
    });
  }
  writeFileSync(homePatchFile(paths), yamlDump(patch, { lineWidth: 120 }));

  // The Settings page reads the profile patch, while the worker also loads the home patch.
  // Mirror the provider rows into the profile patch so its model catalog matches the session.
  const profilePatchPath = profilePatchFile(paths);
  if (existsSync(profilePatchPath)) {
    const parsed = yamlLoad(readFileSync(profilePatchPath, "utf8"));
    if (parsed !== undefined && parsed !== null && !Array.isArray(parsed)) {
      throw new Error(`profile patch must be a YAML list: ${profilePatchPath}`);
    }
    const existing = (parsed as unknown[] | undefined) ?? [];
    const currentIds = new Set(
      patch.map((entry) => entry.id).filter((id): id is string => typeof id === "string"),
    );
    const retained = existing.filter((entry) => {
      if (typeof entry !== "object" || entry === null) return true;
      const id = (entry as { id?: unknown }).id;
      return typeof id !== "string" || !OWNED_PATCH_IDS.has(id) || currentIds.has(id);
    });
    const overrides = new Map(patch.map((entry) => [entry.id, entry]));
    const merged = retained.map((entry) => {
      if (typeof entry !== "object" || entry === null) return entry;
      const id = (entry as { id?: unknown }).id;
      return typeof id === "string" && overrides.has(id) ? overrides.get(id) : entry;
    });
    const present = new Set(
      retained
        .map((entry) =>
          typeof entry === "object" && entry !== null ? (entry as { id?: unknown }).id : undefined,
        )
        .filter((id): id is string => typeof id === "string"),
    );
    for (const entry of patch)
      if (typeof entry.id === "string" && !present.has(entry.id)) merged.push(entry);
    writeFileSync(profilePatchPath, yamlDump(merged, { lineWidth: 120 }));
  }
}

export function copyCredentials(paths: WorkerPaths, file = DEFAULT_CREDENTIALS_FILE): void {
  if (!existsSync(file)) {
    throw new Error(`copyCredentials is enabled but the credential file does not exist: ${file}`);
  }
  mkdirSync(paths.home, { recursive: true });
  copyFileSync(file, join(paths.home, ".credentials.yaml"));
}

/**
 * Copy the generated native tree to the worker's ignored .workspace mount and return the
 * mount root. The native profile and persona reference this copy only; the in-repo path would
 * hand the tested session the repository root, and with it the scenario rubrics.
 */
export function mountNativeTree(paths: WorkerPaths, source: string = NATIVE_ROOT): string {
  const tree = join(source, "pstack");
  if (!existsSync(tree))
    throw new Error("native tree is missing; run vp run native:generate first");
  rmSync(paths.nativeMount, { recursive: true, force: true });
  mkdirSync(paths.nativeMount, { recursive: true });
  cpSync(tree, join(paths.nativeMount, "pstack"), { recursive: true });
  return paths.nativeMount;
}
