import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { build } from "vite-plus/pack";
import { checkClientImports } from "../scripts/lib/check-client-imports.ts";

const roots: string[] = [];
function fixture(): string {
  mkdirSync(".tmp", { recursive: true });
  const root = mkdtempSync(resolve(".tmp/check-client-imports-"));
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

describe("Client imports", () => {
  it.each(["esm", "cjs"] as const)(
    "rejects Node builtins that otherwise remain in %s Client output",
    async (format) => {
      const root = fixture();
      write(root, "package.json", '{"name":"fixture","type":"module"}');
      write(root, "entry.js", 'export { readFileSync } from "node:fs";');
      const options = {
        cwd: root,
        format,
        config: false as const,
        entry: ["entry.js"],
        inputOptions: { platform: "browser" as const },
        dts: false,
        exports: false,
        report: false,
        logLevel: "silent" as const,
        outputOptions: { entryFileNames: "entry.js" },
      };
      await build(options);
      expect(readFileSync(join(root, "dist/entry.js"), "utf8")).toContain("node:fs");
      await expect(build({ ...options, plugins: [checkClientImports()] })).rejects.toThrow(
        /Node import reached the Client bundle: node:fs/,
      );
    },
  );
});
