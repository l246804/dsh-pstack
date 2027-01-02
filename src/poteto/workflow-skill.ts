/** Load the poteto workflow skill: the skills registry first, the packaged file as fallback. */

import { readFile } from "node:fs/promises";
import { dirname } from "node:path";

import type { SkillDefinition } from "@deepseek-ai/dsh-skill";

import { describeError } from "../lib/errors.ts";
import { POTETO_MODE_SKILL_NAME, POTETO_MODE_SKILL_PATH } from "../lib/paths.ts";

export type WorkflowSkill = Pick<SkillDefinition, "content" | "resourceBase">;

export async function loadPotetoWorkflowSkill(
  getSkill: (name: string) => Promise<WorkflowSkill | undefined>,
  fallbackPath: string = POTETO_MODE_SKILL_PATH,
): Promise<WorkflowSkill> {
  const skill = await getSkill(POTETO_MODE_SKILL_NAME);
  if (skill !== undefined) return skill;
  const raw = await readPackagedSkill(fallbackPath);
  return {
    content: stripFrontmatter(raw, fallbackPath),
    resourceBase: { kind: "directory", path: dirname(fallbackPath) },
  };
}

async function readPackagedSkill(path: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    throw new Error(
      `${POTETO_MODE_SKILL_NAME} skill is not available: cannot read ${path}: ${describeError(error)}`,
    );
  }
}

function stripFrontmatter(raw: string, path: string): string {
  const firstLineEnd = raw.indexOf("\n");
  if (firstLineEnd < 0 || raw.slice(0, firstLineEnd).replace(/\r$/, "") !== "---")
    return raw.trim();
  const bodyStart = findClosingFrontmatter(raw, firstLineEnd + 1);
  if (bodyStart === undefined) {
    throw new Error(
      `${POTETO_MODE_SKILL_NAME} skill is not available: ${path} has unterminated frontmatter`,
    );
  }
  return raw.slice(bodyStart).trim();
}

function findClosingFrontmatter(raw: string, start: number): number | undefined {
  let lineStart = start;
  while (lineStart <= raw.length) {
    const nextNewline = raw.indexOf("\n", lineStart);
    const lineEnd = nextNewline < 0 ? raw.length : nextNewline;
    if (raw.slice(lineStart, lineEnd).replace(/\r$/, "") === "---") {
      return nextNewline < 0 ? raw.length : nextNewline + 1;
    }
    if (nextNewline < 0) return undefined;
    lineStart = nextNewline + 1;
  }
  return undefined;
}
