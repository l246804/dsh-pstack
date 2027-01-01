export const VARIANTS = ["native", "adapted"] as const;
export type Variant = (typeof VARIANTS)[number];

export const ENVIRONMENTS = ["base", "render", "preview", "ui"] as const;
export type EnvironmentId = (typeof ENVIRONMENTS)[number];

export interface WorkerRef {
  target: string;
  scenario: string | null;
  slug?: string;
}

export function isVariant(value: string | undefined): value is Variant {
  return value !== undefined && (VARIANTS as readonly string[]).includes(value);
}

export function isManualEnvironment(environment: string): boolean {
  return environment === "preview" || environment === "ui";
}

/** Map pre-migration (variant, environment) combinations to dsh-wpp target names. */
export function targetNameFor(variant: string, environment: string): string {
  if (!isVariant(variant)) {
    throw new Error(`--variant must be one of ${VARIANTS.join(", ")} (got "${variant}")`);
  }
  if (!(ENVIRONMENTS as readonly string[]).includes(environment)) {
    throw new Error(`unknown --environment "${environment}" (known: ${ENVIRONMENTS.join(", ")})`);
  }
  if (isManualEnvironment(environment)) {
    if (variant !== "adapted")
      throw new Error(`${environment} environment only supports --variant adapted`);
    return environment;
  }
  return environment === "base" ? variant : `${variant}-${environment}`;
}

/** Inverse of targetNameFor for worker-state filters; returns null for unknown target names. */
export function variantEnvironmentForTarget(
  target: string,
): { variant: Variant; environment: EnvironmentId } | null {
  for (const variant of VARIANTS) {
    for (const environment of ENVIRONMENTS) {
      try {
        if (targetNameFor(variant, environment) === target) return { variant, environment };
      } catch {
        // Combination such as native/preview is not a target.
      }
    }
  }
  return null;
}

export function parseScenarioIds(value: string | undefined): string[] {
  if (!value) return [];
  return [
    ...new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

export function parsePort(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) throw new Error(`--port must be an integer (got "${value}")`);
  const port = Number(value);
  if (port < 1 || port > 65535) throw new Error(`--port must be between 1 and 65535 (got ${port})`);
  return port;
}

export interface ScenarioTargetInfo {
  id: string;
  targets?: readonly string[];
}

/** Applicability matches dsh-wpp: a scenario runs on a target when listed in scenario.targets (or omitted). */
export function scenarioAppliesToTarget(scenario: ScenarioTargetInfo, target: string): boolean {
  return scenario.targets === undefined || scenario.targets.includes(target);
}

export function applicableScenarioIds(
  scenarios: readonly ScenarioTargetInfo[],
  target: string,
): string[] {
  return scenarios
    .filter((scenario) => scenarioAppliesToTarget(scenario, target))
    .map((scenario) => scenario.id);
}

export interface PrepareSelectionInput {
  variant: string;
  environment: string;
  scenarioIds: readonly string[];
  list: boolean;
  available: readonly ScenarioTargetInfo[];
}

export interface PrepareSelection<T extends ScenarioTargetInfo = ScenarioTargetInfo> {
  target: string;
  manual: boolean;
  scenarios: T[];
  listIds: string[];
}

export function resolvePrepareSelection<T extends ScenarioTargetInfo>(
  input: Omit<PrepareSelectionInput, "available"> & { available: readonly T[] },
): PrepareSelection<T> {
  const target = targetNameFor(input.variant, input.environment);
  const manual = isManualEnvironment(input.environment);
  if (manual && input.scenarioIds.length > 0) {
    throw new Error(`${input.environment} is a manual environment and does not accept scenarios`);
  }
  if (manual && input.list) {
    throw new Error(`--list only applies to scenario environments, not ${input.environment}`);
  }
  if (!manual && !input.list && input.scenarioIds.length === 0) {
    throw new Error(
      "select at least one scenario with --scenarios (or pass --environment preview|ui for a manual worker)",
    );
  }
  const byId = new Map(input.available.map((scenario) => [scenario.id, scenario]));
  const scenarios = input.scenarioIds.map((id) => {
    const found = byId.get(id);
    if (!found) throw new Error(`unknown scenario "${id}"; run --list to see applicable scenarios`);
    if (!scenarioAppliesToTarget(found, target)) {
      throw new Error(
        `scenario ${id} does not run in ${input.variant}/${input.environment} (target ${target})`,
      );
    }
    return found;
  });
  if (scenarios.length === 0 && !input.list && !manual) {
    throw new Error("select at least one scenario with --scenarios");
  }
  return {
    target,
    manual,
    scenarios,
    listIds: input.list ? applicableScenarioIds(input.available, target) : [],
  };
}

export interface StopFilter {
  variant?: string | undefined;
  environment?: string | undefined;
  scenarioIds?: readonly string[];
  target?: string | undefined;
  all?: boolean | undefined;
}

export function selectWorkersToStop<T extends WorkerRef & { configFile?: string }>(
  workers: readonly T[],
  filter: StopFilter,
  configFile?: string,
): T[] {
  return workers.filter((worker) => {
    if (
      configFile !== undefined &&
      worker.configFile !== undefined &&
      worker.configFile !== configFile
    ) {
      return false;
    }
    if (filter.all) return true;
    if (filter.target !== undefined && worker.target !== filter.target) return false;
    if (filter.environment !== undefined || filter.variant !== undefined) {
      const mapped = variantEnvironmentForTarget(worker.target);
      if (mapped === null) return false;
      if (filter.variant !== undefined && mapped.variant !== filter.variant) return false;
      if (filter.environment !== undefined && mapped.environment !== filter.environment)
        return false;
    }
    if (filter.scenarioIds !== undefined && filter.scenarioIds.length > 0) {
      if (worker.scenario === null || !filter.scenarioIds.includes(worker.scenario)) return false;
    }
    return true;
  });
}
