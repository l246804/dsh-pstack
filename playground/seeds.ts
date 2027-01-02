import type { PatchRow } from "dsh-web-profile-playground";

import { localConfig, type RoleRoute } from "./local-config.ts";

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

interface PstackSettingsSeed {
  potetoDefault?: boolean;
  potetoCheckpoint?: { contextPercent: number; triggerTurns: number; repeatTurns: number };
  restrictSubagentModels?: boolean;
}

function hasLocalRoles(): boolean {
  return Object.keys(localConfig.roles ?? {}).length > 0;
}

/**
 * `$DSH_HOME/pstack/settings.json` seed. Native targets do not load the pstack plugin, so
 * writing `potetoDefault: true` for a shared native/adapted scenario is ignored on native
 * and leaves Poteto enabled by default in adapted. Local role seeds are included when set.
 */
export function pstackSettings(settings: PstackSettingsSeed = {}): Record<string, string> {
  return {
    "pstack/settings.json": `${JSON.stringify({ version: 1, potetoDefault: true, ...settings }, null, 2)}\n`,
    ...(hasLocalRoles() ? pstackRoles() : {}),
  };
}

/** `$DSH_HOME/pstack/models.json` seed; local roles merge under the scenario roles. */
export function pstackRoles(
  roles: Record<string, RoleRoute | RoleRoute[]> = {},
): Record<string, string> {
  const entries = Object.entries({ ...localConfig.roles, ...roles }).map(([role, value]) => [
    role,
    (Array.isArray(value) ? value : [value]).map((route) => ({
      kind: "route",
      provider: route.provider,
      model: route.model,
      ...(route.effort === undefined ? {} : { effort: route.effort }),
    })),
  ]);
  return {
    "pstack/models.json": `${JSON.stringify({ version: 2, roles: Object.fromEntries(entries) }, null, 2)}\n`,
  };
}
