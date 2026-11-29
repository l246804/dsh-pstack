import { globSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

function files(root: string, prefix = ""): string[] {
  return readdirSync(join(root, prefix), { withFileTypes: true }).flatMap((entry) => {
    const path = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    return entry.isDirectory() ? files(root, path) : [path];
  });
}

/** Check copied resources and every declared export against the completed build. */
export function checkBuild(root: string): void {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
    exports: Record<string, string>;
  };
  for (const [name, target] of Object.entries(manifest.exports)) {
    const matches = globSync(target, { cwd: root });
    if (matches.length === 0 || matches.some((path) => !statSync(join(root, path)).isFile())) {
      throw new Error(`Missing package export ${name}: ${target}`);
    }
  }
  for (const [source, destination] of [
    ["native/pstack", "dist/pstack"],
    ["skills/.agents/skills", "dist/skills/vendored"],
    ["skills/authored", "dist/skills/authored"],
  ] as const) {
    const expected = files(join(root, source)).sort();
    const actual = files(join(root, destination)).sort();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      throw new Error(`Built resource inventory differs: ${destination}`);
    }
    for (const file of expected) {
      const origin =
        source === "native/pstack" && file === "docs/harness/dsh.md"
          ? "src/dsh.md"
          : `${source}/${file}`;
      if (!readFileSync(join(root, origin)).equals(readFileSync(join(root, destination, file)))) {
        throw new Error(`Built resource differs from ${origin}: ${destination}/${file}`);
      }
    }
  }
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  checkBuild(process.cwd());
  console.log("Build exports and bundled resources match their sources.");
}
