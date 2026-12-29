/** Locale namespaces and catalogs for pstack client surfaces. */

import { common, type CommonKey } from "./common.ts";
import { config, type ConfigKey } from "./config.ts";
import { plugins, type PluginsKey } from "./plugins.ts";
import { poteto, type PotetoKey } from "./poteto.ts";
import { release, type ReleaseKey } from "./release.ts";
import { roles, type RolesKey } from "./roles.ts";
import { skills, type SkillsKey } from "./skills.ts";

export { NS } from "./namespaces.ts";
export type { CommonKey } from "./common.ts";
export type { ConfigKey } from "./config.ts";
export type { PluginsKey } from "./plugins.ts";
export type { PotetoKey } from "./poteto.ts";
export type { ReleaseKey } from "./release.ts";
export type { RolesKey } from "./roles.ts";

export type Translate<K extends string> = (
  key: K,
  vars?: Record<string, string | number>,
) => string;

export interface PstackTranslations {
  readonly common: Translate<CommonKey>;
  readonly config: Translate<ConfigKey>;
  readonly plugins: Translate<PluginsKey>;
  readonly roles: Translate<RolesKey>;
  readonly poteto: Translate<PotetoKey>;
}

declare module "@deepseek-ai/dsh-client-ui-slots/client" {
  interface LocaleNamespaceMap {
    "pstack.common": CommonKey;
    "pstack.config": ConfigKey;
    "pstack.plugins": PluginsKey;
    "pstack.roles": RolesKey;
    "pstack.poteto": PotetoKey;
    "pstack.skills": SkillsKey;
    "pstack.release": ReleaseKey;
  }
}

export const catalogs = { common, config, plugins, roles, poteto, skills, release } as const;
