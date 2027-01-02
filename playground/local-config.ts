import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

export interface RoleRoute {
  readonly provider: string;
  readonly model: string;
  readonly effort?: string;
}

export interface LocalPlaygroundConfig {
  readonly hostPatch?: string;
  readonly model?: RoleRoute;
  readonly altModel?: RoleRoute;
  readonly roles?: Record<string, RoleRoute | RoleRoute[]>;
}

const localFile = fileURLToPath(new URL("./config.local.ts", import.meta.url));

/** Local overrides copied from config.example.ts; environment variables take precedence. */
export const localConfig: LocalPlaygroundConfig = existsSync(localFile)
  ? (((await import(pathToFileURL(localFile).href)) as { default?: LocalPlaygroundConfig })
      .default ?? {})
  : {};
