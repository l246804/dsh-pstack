import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { MANUAL_SKILLS } from "../client/skills/catalogue.ts";
import {
  auditManualSkills,
  readSkillDocumentsWithOverrides,
} from "../../scripts/lib/manual-skills.ts";
import review from "../../scripts/manual-skills.review.json" with { type: "json" };

const documents = readSkillDocumentsWithOverrides(
  fileURLToPath(new URL("../../native/pstack/skills", import.meta.url)),
  fileURLToPath(new URL("../../src/pstack-overrides/pstack/skills", import.meta.url)),
);
const audit = (changed = documents) => auditManualSkills(changed, review, MANUAL_SKILLS);
const change = (path: string, edit: (text: string) => string) =>
  documents.map((doc) => (doc.path === path ? { ...doc, text: edit(doc.text) } : doc));

describe("manual skill coverage and upstream review", () => {
  it("audits the override-applied skill text that ships", () => {
    expect(documents.find((doc) => doc.path === "poteto-help/SKILL.md")?.text).toBe(
      readFileSync(
        fileURLToPath(
          new URL("../../src/pstack-overrides/pstack/skills/poteto-help/SKILL.md", import.meta.url),
        ),
        "utf8",
      ),
    );
  });

  it("gives every bundled skill one reviewed destination and keeps descriptions aligned", () => {
    expect(audit().errors).toEqual([]);
  });

  it("does not mistake a help-directory mention for workflow coverage", () => {
    const changed = change("poteto-help/SKILL.md", (text) => `${text}\nTry /new-skill.\n`);
    changed.push({
      path: "new-skill/SKILL.md",
      text: "---\nname: new-skill\ndescription: A new skill.\n---\n",
    });
    const report = audit(changed);
    expect(report.errors).toContain(
      "new-skill: expected one destination (manual, workflow or excluded), found 0",
    );
    expect(report.skills.find((skill) => skill.name === "new-skill")).toMatchObject({
      destination: "unreviewed",
      mentions: [{ path: "poteto-help/SKILL.md", kind: "mention" }],
      workflowEvidence: [],
    });
  });

  it("blocks silent routing changes even when the referenced name stays the same", () => {
    const report = audit(
      change("poteto-mode/SKILL.md", (text) =>
        text.replace("**architect**", "do not invoke **architect**"),
      ),
    );
    expect(report.errors).toEqual(
      expect.arrayContaining([expect.stringContaining("Workflow sources changed")]),
    );
  });

  it("flags removed skills and changed descriptions for translation review", () => {
    expect(audit(documents.filter((doc) => doc.path !== "how/SKILL.md")).errors).toContain(
      "Manual skill removed or renamed: how",
    );
    expect(
      audit(
        change("bro/SKILL.md", (text) =>
          text.replace("Restate the last message", "Explain the last message"),
        ),
      ).errors,
    ).toEqual(
      expect.arrayContaining([expect.stringContaining("bro: upstream description changed")]),
    );
  });

  it("checks user invocation while allowing DSH's read-file workflow adaptation", () => {
    expect(
      audit(
        change("bro/SKILL.md", (text) =>
          text.replace("name: bro", "name: bro\nuser-invocable: false"),
        ),
      ).errors,
    ).toContain("bro: no longer user-invocable; review its entry.");
    expect(audit().skills.find((skill) => skill.name === "architect")).toMatchObject({
      destination: "workflow",
      disableModelInvocation: true,
    });
  });

  it("keeps indirect workflow evidence separate from the directory of commands", () => {
    const report = audit();
    expect(report.skills.find((skill) => skill.name === "typescript-best-practices")).toMatchObject(
      {
        destination: "workflow",
        workflowEvidence: [
          expect.objectContaining({ path: "principle-type-system-discipline/SKILL.md" }),
        ],
      },
    );
    const removed = audit(
      change("principle-type-system-discipline/SKILL.md", (text) =>
        text.replace("**typescript-best-practices**", "syntax guidance"),
      ),
    );
    expect(removed.errors).toEqual(
      expect.arrayContaining([expect.stringContaining("Indirect route needs")]),
    );
  });
});
