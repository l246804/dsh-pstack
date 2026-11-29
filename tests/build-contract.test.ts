import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { build } from "vite-plus/pack";
import { buildContract } from "../scripts/lib/build-contract.ts";

const roots: string[] = [];
function fixture(): string {
  mkdirSync(".tmp", { recursive: true });
  const root = mkdtempSync(resolve(".tmp/build-contract-"));
  roots.push(root);
  return root;
}

function write(root: string, file: string, text: string): void {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("build module boundaries", () => {
  it.each(["@deepseek-ai/example", "react", "react-dom"])(
    "rejects bundling %s and accepts an external import",
    async (dependency) => {
      const root = fixture();
      write(root, "package.json", JSON.stringify({ name: "fixture", type: "module" }));
      write(
        root,
        `node_modules/${dependency}/package.json`,
        JSON.stringify({ name: dependency, type: "module", exports: "./index.js" }),
      );
      write(root, `node_modules/${dependency}/index.js`, "export const value = 42;");
      write(root, "entry.js", `export { value } from ${JSON.stringify(dependency)};`);
      const options = {
        cwd: root,
        config: false as const,
        entry: ["entry.js"],
        dts: false,
        exports: false,
        report: false,
        logLevel: "silent" as const,
        plugins: [buildContract()],
        outputOptions: { entryFileNames: "entry.js" },
      };
      await expect(build({ ...options, deps: { alwaysBundle: [dependency] } })).rejects.toThrow(
        /Host-provided runtime was bundled/,
      );
      await build({ ...options, deps: { neverBundle: [dependency] } });
      expect(readFileSync(join(root, "dist/entry.js"), "utf8")).toContain(dependency);
    },
  );

  it.each(["esm", "cjs"] as const)(
    "rejects Node builtins in %s Client output while allowing them for Host",
    async (format) => {
      const root = fixture();
      write(root, "package.json", '{"name":"fixture","type":"module"}');
      write(root, "entry.js", 'export { readFileSync } from "node:fs";');
      const options = {
        cwd: root,
        format,
        config: false as const,
        entry: ["entry.js"],
        dts: false,
        exports: false,
        report: false,
        logLevel: "silent" as const,
      };
      await expect(build({ ...options, plugins: [buildContract(true)] })).rejects.toThrow(
        /Node import reached the Client/,
      );
      await build({ ...options, plugins: [buildContract()] });
    },
  );
});
