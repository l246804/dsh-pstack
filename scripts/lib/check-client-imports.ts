import { isBuiltin } from "node:module";
import type { TsdownPlugin } from "vite-plus/pack";

export function checkClientImports(): TsdownPlugin {
  return {
    name: "pstack-check-client-imports",
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk") continue;
        const builtin = [...chunk.imports, ...chunk.dynamicImports].find(isBuiltin);
        if (builtin !== undefined)
          throw new Error(`Node import reached the Client bundle: ${builtin}`);
      }
    },
  };
}
