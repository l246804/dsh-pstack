import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const PSTACK_OVERRIDES = "src/pstack-overrides/pstack";
const directory = fileURLToPath(new URL(`../../${PSTACK_OVERRIDES}/`, import.meta.url));

export function listPstackOverrides(): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}
