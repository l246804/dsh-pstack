import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { build } from "vite-plus/pack";
import { buildContract } from "../scripts/lib/build-contract.ts";
import { checkBuild } from "../scripts/check-build.ts";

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

describe("built resources", () => {
  function resources(): string {
    const root = fixture();
    write(
      root,
      "package.json",
      JSON.stringify({ exports: { ".": "./dist/index.mjs", "./locale/*": "./locale/*.json" } }),
    );
    write(root, "dist/index.mjs", "export {};");
    write(root, "locale/en.json", "{}");
    write(root, "src/dsh.md", "adapted answers");
    for (const [source, target] of [
      ["native/pstack", "dist/pstack"],
      ["skills/.agents/skills", "dist/skills/vendored"],
      ["skills/authored", "dist/skills/authored"],
    ]) {
      write(root, `${source}/example/SKILL.md`, "skill content");
      cpSync(join(root, source!), join(root, target!), { recursive: true });
    }
    write(root, "native/pstack/docs/harness/dsh.md", "native answers");
    write(root, "dist/pstack/docs/harness/dsh.md", "adapted answers");
    return root;
  }

  it("accepts the adapted answer overlay and complete copied trees", () => {
    expect(() => checkBuild(resources())).not.toThrow();
  });

  it.each([
    ["dist/index.mjs", "Missing package export"],
    ["locale/en.json", "Missing package export"],
    ["dist/skills/authored/example/SKILL.md", "inventory differs"],
  ])("rejects a missing shipped file: %s", (file, error) => {
    const root = resources();
    rmSync(join(root, file!));
    expect(() => checkBuild(root)).toThrow(error);
  });

  it.each(["dist/pstack/docs/harness/dsh.md", "dist/skills/vendored/example/SKILL.md"])(
    "rejects content from the wrong source: %s",
    (file) => {
      const root = resources();
      write(root, file, "incorrect content");
      expect(() => checkBuild(root)).toThrow("Built resource differs");
    },
  );
});
