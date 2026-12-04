import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { packedRoleDocPaths } from "../scripts/lib/packed-role-docs.ts";
import { resolveDshHome } from "../src/lib/dsh-home.ts";
import { pstackHomePaths } from "../src/pstack/home.ts";
import { createPstackRolesTool, type RoleCapability } from "../src/role-catalog.ts";

const packed = new URL("../dist/pstack/", import.meta.url);
const skill = readFileSync(new URL("skills/setup-pstack/SKILL.md", packed), "utf8");
const save = /^4\. Save .*? to `\$DSH_HOME\/([^`]+)`/m.exec(skill);
assert.ok(save, "The bundled skill must specify where to save the role configuration");
const example = /```json\n([\s\S]+?)\n\s*```/.exec(skill)?.[1];
assert.ok(example, "The bundled skill must include a role-file example");
assert.match(skill, /^5\. Query `pstack_roles` again\./m);

for (const path of packedRoleDocPaths) {
  const markdown = readFileSync(new URL(path, packed), "utf8");
  assert.doesNotMatch(markdown, /pstack-models\.mdc|alwaysApply: true/, path);
}

mkdirSync(".tmp", { recursive: true });
const directory = mkdtempSync(join(".tmp", "packed-role-config-"));
try {
  const dshHome = resolveDshHome({ DSH_HOME: directory });
  const documentedPath = join(dshHome, save[1]!);
  assert.equal(documentedPath, pstackHomePaths(dshHome).models);
  mkdirSync(dirname(documentedPath), { recursive: true });
  writeFileSync(documentedPath, example);

  const result = (await createPstackRolesTool(dshHome).execute({}, {
    signal: new AbortController().signal,
  } as never)) as { roles: readonly RoleCapability[] };
  assert.deepEqual(result.roles.find((entry) => entry.role === "bug-fix")?.routes, [
    { provider: "example-provider", model: "example-model", reasoning_effort: "example-effort" },
  ]);
  assert.deepEqual(result.roles.find((entry) => entry.role === "judgment and prose")?.routes, [
    { inherit: true },
  ]);
  console.log("Bundled setup instructions round-trip through pstack_roles with a custom DSH_HOME.");
} finally {
  rmSync(directory, { recursive: true, force: true });
}
