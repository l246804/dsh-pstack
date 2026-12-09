import { builtinModules } from "node:module";
import { globSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync, Visitor } from "vite-plus";
import { describe, expect, it } from "vite-plus/test";

interface Dependency {
  target: string;
  runtime: boolean;
}

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const root = join(projectRoot, "src");
const within = (directory: string, path: string) => path.startsWith(`${directory}${sep}`);
const files = globSync("**/*.{ts,tsx}", { cwd: root })
  .map((file) => join(root, file))
  .filter((file) => !within(join(root, "tests"), file));
expect(files.length, `source files under ${root}`).toBeGreaterThan(0);
const graph = new Map<string, Dependency[]>();
for (const file of files) {
  const source = parseSync(file, readFileSync(file, "utf8"));
  expect(source.errors, file).toEqual([]);
  const dependencies: Dependency[] = [];
  const add = (specifier: string, runtime: boolean) => {
    const target = specifier.startsWith(".")
      ? resolve(dirname(file), specifier.split("?")[0])
      : specifier;
    dependencies.push({ target, runtime });
  };
  new Visitor({
    ImportDeclaration(node) {
      const typeOnly =
        node.importKind === "type" ||
        (node.specifiers.length > 0 &&
          node.specifiers.every(
            (item) => item.type === "ImportSpecifier" && item.importKind === "type",
          ));
      add(node.source.value, !typeOnly);
    },
    ExportNamedDeclaration(node) {
      if (!node.source) return;
      const typeOnly =
        node.exportKind === "type" ||
        (node.specifiers.length > 0 && node.specifiers.every((item) => item.exportKind === "type"));
      add(node.source.value, !typeOnly);
    },
    ExportAllDeclaration(node) {
      add(node.source.value, node.exportKind !== "type");
    },
    ImportExpression(node) {
      if (node.source.type === "Literal" && typeof node.source.value === "string")
        add(node.source.value, true);
    },
    CallExpression(node) {
      const argument = node.arguments[0];
      if (
        node.callee.type === "Identifier" &&
        node.callee.name === "require" &&
        argument?.type === "Literal" &&
        typeof argument.value === "string"
      )
        add(argument.value, true);
    },
    TSImportType(node) {
      add(node.source.value, false);
    },
  }).visit(source.program);
  graph.set(file, dependencies);
}

const label = (path: string) => (isAbsolute(path) ? relative(projectRoot, path) : path);

describe("source dependency boundaries", () => {
  it("keeps production modules independent of repository tooling and plugin entries", () => {
    const violations: string[] = [];
    for (const [file, dependencies] of graph) {
      for (const { target } of dependencies) {
        if (isAbsolute(target) && !within(root, target)) {
          violations.push(`${label(file)} -> ${label(target)} leaves src`);
        }
        if (graph.has(target) && dirname(target) === root) {
          violations.push(`${label(file)} -> ${label(target)} imports a plugin entry`);
        }
        if (within(join(root, "tests"), target)) {
          violations.push(`${label(file)} -> ${label(target)} imports tests`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps the Client and shared Remote runtime graph free of Node builtins", () => {
    const violations: string[] = [];
    const visited = new Set<string>();
    const visit = (file: string, chain: string[]) => {
      if (visited.has(file)) return;
      visited.add(file);
      for (const { target, runtime } of graph.get(file) ?? []) {
        if (!runtime) continue;
        const next = [...chain, label(target)];
        if (target.startsWith("node:") || builtinModules.includes(target)) {
          violations.push(next.join(" -> "));
        } else if (graph.has(target)) {
          visit(target, next);
        }
      }
    };
    for (const file of graph.keys()) {
      if (within(join(root, "client"), file) || within(join(root, "shared"), file)) {
        visit(file, [label(file)]);
      }
    }
    expect(violations).toEqual([]);
  });
});
