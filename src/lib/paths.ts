/**
 * Package-internal resource locations.
 *
 * The bundler writes public entries to `dist/`. The generated pstack tree is
 * copied to `dist/pstack/`, and vendored skills to `dist/skills/vendored/`.
 */

import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** The package root, from a bundled entry in `dist/`. */
const PACKAGE_ROOT = resolve(here, "..");

/** The shipped output tree. */
const DIST_ROOT = join(PACKAGE_ROOT, "dist");

/** The generated pstack tree. */
const PSTACK_ROOT = join(DIST_ROOT, "pstack");

/** The generated pstack skills. */
const SKILLS_ROOT = join(PSTACK_ROOT, "skills");

/** The registry name of the bundled `poteto-mode` skill. */
export const POTETO_MODE_SKILL_NAME = "poteto-mode";

/**
 * The `poteto-mode` instruction path used by the `poteto-agent` delegate brief.
 */
export const POTETO_MODE_SKILL_PATH = join(SKILLS_ROOT, POTETO_MODE_SKILL_NAME, "SKILL.md");
