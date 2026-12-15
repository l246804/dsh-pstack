import type { PstackSettings } from "../../src/pstack/settings.ts";

export const VARIANTS = ["native", "adapted"] as const;
export type Variant = (typeof VARIANTS)[number];

export function isVariant(value: unknown): value is Variant {
  return typeof value === "string" && VARIANTS.some((variant) => variant === value);
}

export interface TestTarget {
  provider: string;
  model: string;
  effort: string;
}

export interface ProviderModel {
  id: string;
  name?: string;
  contextWindow?: number;
  maxTokens?: number;
  input?: Array<"text" | "image">;
  reasoningEfforts?: Record<string, string | null>;
}

/**
 * One entry of the DSH `dsh-llm-deepseek` model catalog. Mirrors the upstream
 * shape: modality list is `inputModalities`, and reasoning tiers live on the
 * provider, not on each model.
 */
export interface DeepSeekModel {
  id: string;
  name?: string;
  description?: string;
  contextWindow?: number;
  maxTokens?: number;
  inputModalities?: Array<"text" | "image">;
  imagePixelBudget?: number | "low";
  imageTargetBytes?: number;
  systemPromptUpdate?: "in-history";
  toolUpdate?: "in-history" | "addition-only";
}

export type ProviderConfig =
  | {
      kind: "pi-ai";
      apiKey: string;
      apiKeyEnv: string;
      api?: string;
      baseURL?: string;
      reasoning: string;
      models: ProviderModel[];
    }
  | {
      kind: "deepseek-api-key";
      apiKey: string;
      apiKeyEnv: string;
      models?: DeepSeekModel[];
      reasoning?: string;
    }
  | {
      kind: "deepseek-account";
      modelOverrides?: Record<string, unknown>;
      reasoning?: string;
    };

export type RoleModels = Record<string, TestTarget | TestTarget[]>;

export interface RuntimeConfig {
  /** Network namespace strategy for worker containers. */
  networkMode: "host" | "bridge";
  /** Base host port for the first worker in host mode. */
  workerPortBase: number;
  /** Root for isolated mounts, including scenario homes. */
  workspaceRoot: string;
  /** Root for worker logs, URLs and persistent manual homes. */
  workersDir: string;
  /** Docker-compatible CLI binary. */
  dockerBin: string;
  /** DSH CLI binary. */
  dshBin: string;
  /** Vite+ CLI binary. */
  vpxBin: string;
  /** pnpm binary. */
  pnpmBin: string;
}

export interface PlaygroundConfig {
  testModel: TestTarget;
  providers: Record<string, ProviderConfig>;
  roleModels?: RoleModels;
  runtime: RuntimeConfig;
  copyCredentials?: boolean;
  credentialsFile?: string;
}

export interface WorkspaceFixture {
  files?: Record<string, string>;
  /** Bare sources go to the workspace. Only explicitly declared home assets leave it. */
  assets?: Record<string, string | { source: string; root: "home" | "workspace" }>;
}

export interface BehaviorScenario {
  id: string;
  workspace?: WorkspaceFixture;
  settings?: Partial<PstackSettings>;
  agentTeamsDefault?: boolean;
  /** Session file policy. Only opt out of workspace-write for tasks that need it. */
  sandbox?: "workspace-write" | "danger-full-access";
  /** Instructions for the verifying agent, never sent wholesale to the tested session. */
  steps: readonly [string, ...string[]];
  rubric: string;
  /** Variants this probe is allowed to run in; omitted means both native and adapted. */
  variants?: readonly Variant[];
  /** Environments this probe runs in; omitted means only the base environment. */
  environments?: readonly string[];
  /** Capability id this probe covers. */
  capability: string;
  /** Scenario kind: gap (linked to the native gap list) or regression. */
  kind: "gap" | "regression";
  /** Native gap id this scenario verifies; required for gap scenarios. */
  gap?: string;
}

export type EnvironmentKind = "base" | "capability" | "conflict";

export interface EnvironmentMatrix {
  id: string;
  /** Why this environment exists. Written in Chinese. */
  description: string;
  kind: EnvironmentKind;
  enabledPluginPackages: string[];
}
