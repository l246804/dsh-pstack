import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";

import { parseOptions } from "../scripts/lib/cli.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIRECTORIES = ["scripts", "native/scripts", "playground/scripts", "playground/runner/cli"];

describe("repository CLI options", () => {
  it("ignores the separator Vite+ forwards and rejects unknown or positional arguments", () => {
    expect(parseOptions({ check: { type: "boolean" } }, ["--", "--check"])).toEqual({
      check: true,
    });
    expect(() => parseOptions({ check: { type: "boolean" } }, ["--unknown"])).toThrow();
    expect(() => parseOptions({ check: { type: "boolean" } }, ["positional"])).toThrow();
  });

  it("routes option parsing through scripts/lib/cli.ts", () => {
    const usesParseArgs = (text: string) =>
      text.split(/\r?\n/).some((line) => {
        const trimmed = line.trimStart();
        if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
          return false;
        }
        return /\bparseArgs\s*\(/.test(line);
      });
    const offenders = DIRECTORIES.flatMap((directory) =>
      globSync(`${directory}/**/*.ts`, { cwd: ROOT })
        .filter((file) => file.split("\\").join("/") !== "scripts/lib/cli.ts")
        .filter((file) => usesParseArgs(readFileSync(join(ROOT, file), "utf8"))),
    );
    expect(offenders, "use parseOptions from scripts/lib/cli.ts instead of parseArgs").toEqual([]);
  });
});
