import { readFileSync } from "node:fs";
import { load } from "js-yaml";
import { describe, expect, it } from "vite-plus/test";
import { MANUAL_SKILLS } from "../client/skills/catalogue.ts";

describe("manual skill description review", () => {
  for (const skill of MANUAL_SKILLS) {
    it(`keeps /${skill.name} aligned with the bundled skill`, () => {
      const file = new URL(`../../native/pstack/skills/${skill.name}/SKILL.md`, import.meta.url);
      const text = readFileSync(file, "utf8");
      const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u)?.[1];
      expect(frontmatter, `${skill.name}: missing skill frontmatter`).toBeDefined();
      const source = load(frontmatter!) as { name: string; description: string };
      expect(source.name).toBe(skill.name);
      expect(
        skill.description,
        `${skill.name}: upstream description changed. Review the translations, scenario title and group before updating catalogue.ts.`,
      ).toBe(source.description);
    });
  }
});
