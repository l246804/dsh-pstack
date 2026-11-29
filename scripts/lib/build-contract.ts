import { isBuiltin } from "node:module";
import type { TsdownPlugin } from "vite-plus/pack";

/** Check resolved modules, including dependencies that were accidentally bundled. */
function checkBundledModules(ids: readonly string[]): void {
  for (const id of ids) {
    const path = id.replaceAll("\\", "/");
    if (/\/node_modules\/(?:@deepseek-ai\/|react(?:-dom)?\/)/.test(path)) {
      throw new Error(`Host-provided runtime was bundled: ${id}`);
    }
  }
}

/** Enforce runtime boundaries against the bundler's actual output graph. */
export function buildContract(browser = false): TsdownPlugin {
  return {
    name: "pstack-build-contract",
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk" || /\.d\.[cm]?ts$/.test(chunk.fileName)) continue;
        checkBundledModules(Object.keys(chunk.modules));
        if (browser) {
          const builtin = [...chunk.imports, ...chunk.dynamicImports].find(isBuiltin);
          if (builtin !== undefined)
            throw new Error(`Node import reached the Client bundle: ${builtin}`);
        }
      }
    },
  };
}
