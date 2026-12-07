/** Scenario ids become workspace directory and record file names. */
const SCENARIO_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidScenarioId(id: string): boolean {
  return SCENARIO_ID.test(id);
}
