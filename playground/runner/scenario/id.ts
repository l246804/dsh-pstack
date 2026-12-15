/** Scenario ids name the host-side worker directories used by prepare and stop. */
const SCENARIO_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidScenarioId(id: string): boolean {
  return SCENARIO_ID.test(id);
}
