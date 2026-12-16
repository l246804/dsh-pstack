import { VARIANTS, type BehaviorScenario } from "../types.ts";
import { DEFAULT_ENVIRONMENTS, DEFAULT_VARIANTS } from "./defaults.ts";
import { environments } from "./environments.ts";
import { isValidScenarioId } from "./id.ts";

const ENVIRONMENT_IDS = new Set(environments.map((environment) => environment.id));

/**
 * Probes live flat under playground/scenarios. Each file default-exports a
 * BehaviorScenario; the registry supplies shared defaults for variants and
 * environments so individual probes only declare deliberate deviations.
 */
const modules = import.meta.glob<{ default: BehaviorScenario }>("../../scenarios/*.ts", {
  eager: true,
});

const collected = Object.values(modules)
  .map((module) => module.default)
  .filter(
    (scenario): scenario is BehaviorScenario =>
      scenario !== undefined && typeof scenario.id === "string",
  )
  .map((scenario) => ({
    ...scenario,
    variants: scenario.variants ?? DEFAULT_VARIANTS,
    environments: scenario.environments ?? DEFAULT_ENVIRONMENTS,
  }))
  .map((scenario) => {
    if (!isValidScenarioId(scenario.id)) {
      throw new Error(
        `invalid scenario id ${JSON.stringify(scenario.id)}; use lower-case letters, digits, and single hyphens`,
      );
    }
    const problems = scenarioDefinitionProblems(scenario);
    if (problems.length > 0) throw new Error(problems.join("; "));
    return scenario;
  });

const duplicates = collected
  .map((scenario) => scenario.id)
  .filter((id, index, ids) => ids.indexOf(id) !== index);
if (duplicates.length > 0) throw new Error(`duplicate scenario ids: ${duplicates.join(", ")}`);

export const behaviorScenarios: readonly BehaviorScenario[] = collected;
export const scenariosById = new Map(behaviorScenarios.map((scenario) => [scenario.id, scenario]));

/** Check the declaration fields whose typos would hide a scenario from runs. */
export function scenarioDefinitionProblems(scenario: BehaviorScenario): string[] {
  const problems: string[] = [];
  for (const variant of scenario.variants ?? []) {
    if (!VARIANTS.includes(variant)) {
      problems.push(`scenario ${scenario.id} names unknown variant ${JSON.stringify(variant)}`);
    }
  }
  for (const environment of scenario.environments ?? []) {
    if (!ENVIRONMENT_IDS.has(environment)) {
      problems.push(
        `scenario ${scenario.id} names unknown environment ${JSON.stringify(environment)}`,
      );
    }
  }
  return problems;
}

export function behaviorScenario(id: string): BehaviorScenario {
  const scenario = scenariosById.get(id);
  if (!scenario) throw new Error(`unknown scenario: ${id}`);
  return scenario;
}
