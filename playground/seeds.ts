import type { PatchRow } from "dsh-web-profile-playground";

import type { RoleRoute } from "./host-profile.ts";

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

export interface PstackSettingsSeed {
  potetoDefault?: boolean;
  potetoCheckpoint?: { contextPercent: number; triggerTurns: number; repeatTurns: number };
  potetoCheckpointPrompt?: string;
  restrictSubagentModels?: boolean;
}

/**
 * `$DSH_HOME/pstack/settings.json` seed. Native targets do not load the pstack plugin, so
 * writing `potetoDefault: true` for a shared native/adapted scenario is ignored on native
 * and leaves Poteto enabled by default in adapted.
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
