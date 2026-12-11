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

export interface BrowserConfig {
  mode?: "managed" | "cdp";
  cdpUrl?: string;
  headed?: boolean;
}

export type RoleModels = Record<string, TestTarget | TestTarget[]>;

export interface RuntimeConfig {
  /** One scenario's wall-clock budget in milliseconds. */
  scenarioTimeoutMs: number;
  /** Wait budget after one main turn ends. */
  turnTimeoutMs: number;
  /** Wait budget for delegated subagents after the main turn. */
  subagentTimeoutMs: number;
  /** Network namespace strategy for worker containers. */
  networkMode: "host" | "bridge";
  /** Base host port for the first worker in host mode. */
  workerPortBase: number;
  /** Machine-capacity policy for parallel workers. */
  workerCapacity: {
    coreHeadroom: number;
    memoryFraction: number;
    memoryPerWorkerGB: number;
  };
  /** Root under the ignored repository workspace where each worker keeps its workspace. */
  workspaceRoot: string;
  /** Root for worker home, browser, evidence, and logs. */
  workersDir: string;
  /** Docker-compatible CLI binary. */
  dockerBin: string;
  /** DSH CLI binary. */
  dshBin: string;
  /** Vite+ CLI binary. */
  vpxBin: string;
  /** pnpm binary. */
  pnpmBin: string;
  /** Host Chrome binary; omitted means discover the installed browser. */
  chromePath?: string;
}

export interface PlaygroundConfig {
  testModel: TestTarget;
  providers: Record<string, ProviderConfig>;
  roleModels?: RoleModels;
  /**
   * Extra fields for the worker's `$DSH_HOME/pstack/settings.json`, written before the
   * worker starts. Use it to start a verification worker on non-default checkpoint or
   * workflow settings instead of changing them in the UI.
   */
  pstackSettings?: Record<string, unknown>;
  browser?: BrowserConfig;
  runtime: RuntimeConfig;
  copyCredentials?: boolean;
  credentialsFile?: string;
}

export type Assertion =
  | { kind: "turn-completed" }
  | { kind: "artifact-contains"; path: string; text: string }
  | { kind: "artifact-not-contains"; path: string; text: string }
  | { kind: "artifact-exists"; path: string }
  | { kind: "artifact-dir-nonempty"; path: string }
  | { kind: "artifact-absent"; path: string };

/** A root a scenario asset may be placed into. */
export const FIXTURE_ROOTS = ["workspace", "home"] as const;
export type FixtureRoot = (typeof FIXTURE_ROOTS)[number];

export function isFixtureRoot(value: unknown): value is FixtureRoot {
  return typeof value === "string" && FIXTURE_ROOTS.some((root) => root === value);
}

export interface ScenarioAsset {
  /** Repository-relative fixture file copied into the run. */
  source: string;
  /** Destination root; omitted means the scenario workspace. */
  root?: FixtureRoot;
}

export interface WorkspaceFixture {
  files: Record<string, string>;
  /**
   * Files copied from repository fixture paths. The key is the destination relative to
   * `root`: the scenario workspace by default, or the worker home for files the session
   * must find outside its workspace, such as `.cursor/rules/pstack-models.mdc`.
   */
  assets?: Record<string, string | ScenarioAsset>;
}

export interface SemanticRubric {
  prompt: string;
}

export interface UiObservation {
  id: string;
  description: string;
}

/**
 * One ordered action in a scenario. A prompt runs in the open session; `new-session`
 * switches to a fresh session in the same workspace; `pstack-settings` merges a patch
 * into the worker's `$DSH_HOME/pstack/settings.json` before the next prompt.
 */
export type ScenarioStep =
  | { readonly kind: "prompt"; readonly prompt: string }
  | { readonly kind: "new-session" }
  | { readonly kind: "pstack-settings"; readonly patch: Record<string, unknown> };

export interface BehaviorScenario {
  id: string;
  steps: ScenarioStep[];
  workspace: WorkspaceFixture;
  assertions: Assertion[];
  rubric: SemanticRubric;
  uiObservations: UiObservation[];
  /** Variants this probe is allowed to run in; omitted means both native and adapted. */
  variants?: readonly Variant[];
  /** Environments this probe runs in; omitted means only the base environment. */
  environments?: readonly string[];
  answers?: Array<{ match: string; selected?: string[]; custom?: string }>;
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

export interface RunEnvironment {
  worker: number;
  dshVersion: string;
  /** The released pstack version pinned in native/upstream.lock.json at capture time. */
  pstackVersion: string;
  matrix: EnvironmentMatrix;
  upstreamRevision: string;
}

export interface SessionFacts {
  sessionId: string;
  sessionFile: string;
  workspacePath: string | null;
  agentPreset: string | null;
  turnEndReason: string | null;
  userText: string;
  /** Every user-authored turn text in order; userText stays the first one for the entry check. */
  userTexts: string[];
  autoAnswers: Array<{ question: string; answer: string }>;
}

/** One session a scenario used, with the prompt that opened it and the route it ran. */
export interface RunSessionFacts extends SessionFacts {
  prompt: string;
  target: TestTarget | null;
}

export interface ArtifactEvidence {
  recordFile: string;
  screenshotFile?: string;
}

/** Execution and mechanical checks only; semantic conclusions live in result.md. */
export const RUN_STATUSES = ["completed", "failed", "blocked"] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export interface RunRecord {
  scenarioId: string;
  variant: Variant;
  environment: RunEnvironment;
  /** Every session the scenario used, in order; the last one holds the captured state. */
  sessions: RunSessionFacts[];
  artifacts: ArtifactEvidence;
  mechanicalFailures: string[];
  status: RunStatus;
  /** Why execution stopped before the mechanical checks completed. */
  blockedReason?: string;
  capturedAt: string;
  batchId?: string;
}
