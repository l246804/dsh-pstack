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

  it("gives every bundled skill a reviewed destination and keeps descriptions aligned", () => {
    expect(audit().errors).toEqual([]);
  });

  it("keeps poteto-mode as a described manual entry with no workflow evidence", () => {
    const skill = audit().skills.find((skill) => skill.name === "poteto-mode");
    expect(skill).toMatchObject({
      destination: "manual",
      workflowEvidence: [],
    });
    expect(skill?.described).toBe(
      review.described.find((entry) => entry.name === "poteto-mode")?.reason,
    );
  });

  it("keeps setup-pstack as a described manual entry with no workflow evidence", () => {
    const skill = audit().skills.find((skill) => skill.name === "setup-pstack");
    expect(skill).toMatchObject({
      destination: "manual",
      workflowEvidence: [],
    });
    expect(skill?.described).toBe(
      review.described.find((entry) => entry.name === "setup-pstack")?.reason,
    );
  });

  it("lets a workflow-invoked skill keep a manual entry", () => {
    const skill = audit().skills.find((skill) => skill.name === "no-comments");
    expect(skill).toMatchObject({ destination: "manual" });
    expect(skill?.workflowEvidence.length).toBeGreaterThan(0);
  });

  it("rejects an excluded skill that also keeps a manual entry", () => {
    const withManualExclusion = auditManualSkills(
      documents,
      { ...review, excluded: { ...review.excluded, bro: "排除理由" } },
      MANUAL_SKILLS,
    );
    expect(withManualExclusion.errors).toContain("bro: excluded skills cannot also be manual");
  });

  it("does not mistake a help-directory mention for workflow coverage", () => {
    const changed = change("poteto-help/SKILL.md", (text) => `${text}\nTry /new-skill.\n`);
    changed.push({
      path: "new-skill/SKILL.md",
      text: "---\nname: new-skill\ndescription: A new skill.\n---\n",
    });
    const report = audit(changed);
    expect(report.errors).toContain(
      "new-skill: expected a reviewed destination (manual, workflow or excluded), found 0",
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
    ).toContain(
      "bro: user-invocable: false cannot stay in the manual picker; remove it from src/client/skills/catalogue.ts or restore user-invocable.",
    );
    expect(audit().skills.find((skill) => skill.name === "architect")).toMatchObject({
      destination: "workflow",
      disableModelInvocation: true,
    });
  });

  it("requires every exclusion to name an existing skill and a reason", () => {
    const withExclusions = auditManualSkills(
      documents,
      {
        ...review,
        excluded: { ...review.excluded, "missing-skill": "x", "make-bot-ui": "" },
      },
      MANUAL_SKILLS,
    );
    expect(withExclusions.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          "Excluded skill missing-skill does not exist; remove it from scripts/manual-skills.review.json",
        ),
        expect.stringContaining(
          "make-bot-ui: add an exclusion reason in scripts/manual-skills.review.json",
        ),
      ]),
    );
  });

  it("requires every described skill to name an existing skill and a reason", () => {
    const withDescribed = auditManualSkills(
      documents,
      {
        ...review,
        described: [
          ...review.described,
          { name: "missing-skill", reason: "x" },
          { name: "setup-pstack", reason: "" },
        ],
      },
      MANUAL_SKILLS,
    );
    expect(withDescribed.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          "Described skill missing-skill does not exist; remove it from scripts/manual-skills.review.json",
        ),
        expect.stringContaining(
          "setup-pstack: add a described reason in scripts/manual-skills.review.json",
        ),
      ]),
    );
  });

  it("rejects duplicate, excluded and non-manual described skills", () => {
    const withInvalid = auditManualSkills(
      documents,
      {
        ...review,
        described: [
          ...review.described,
          { name: "setup-pstack", reason: "duplicate" },
          { name: "make-bot-ui", reason: "excluded too" },
          { name: "architect", reason: "not manual" },
        ],
      },
      MANUAL_SKILLS,
    );
    expect(withInvalid.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          "Described skill setup-pstack is listed more than once; remove the duplicate from scripts/manual-skills.review.json",
        ),
        expect.stringContaining(
          "make-bot-ui: cannot be both described and excluded in scripts/manual-skills.review.json",
        ),
        expect.stringContaining(
          "architect: described skill must be listed in src/client/skills/catalogue.ts",
        ),
      ]),
    );
  });

  it("requires every manual entry to record a non-empty reason", () => {
    const dropped = auditManualSkills(
      documents,
      { ...review, manual: review.manual.filter((entry) => entry.name !== "bro") },
      MANUAL_SKILLS,
    );
    expect(dropped.errors).toContain(
      "bro: add a manual reason in scripts/manual-skills.review.json",
    );
    const emptied = auditManualSkills(
      documents,
      {
        ...review,
        manual: review.manual.map((entry) =>
          entry.name === "bro" ? { ...entry, reason: "" } : entry,
        ),
      },
      MANUAL_SKILLS,
    );
    expect(emptied.errors).toContain(
      "bro: add a manual reason in scripts/manual-skills.review.json",
    );
  });

  it("rejects manual records outside the catalogue as stale", () => {
    const stale = auditManualSkills(
      documents,
      { ...review, manual: [...review.manual, { name: "architect", reason: "workflow only" }] },
      MANUAL_SKILLS,
    );
    expect(stale.errors).toContain(
      "Manual record architect is not in src/client/skills/catalogue.ts; remove it from scripts/manual-skills.review.json",
    );
  });

  it("rejects duplicate manual records", () => {
    const duplicated = auditManualSkills(
      documents,
      { ...review, manual: [...review.manual, { name: "no-comments", reason: "duplicate" }] },
      MANUAL_SKILLS,
    );
    expect(duplicated.errors).toContain(
      "Manual record no-comments is listed more than once; remove the duplicate from scripts/manual-skills.review.json",
    );
  });

  it("carries the recorded manual reason into manual report rows", () => {
    const report = audit();
    expect(report.skills.find((skill) => skill.name === "poteto-mode")?.manualReason).toBe(
      review.manual.find((entry) => entry.name === "poteto-mode")?.reason,
    );
    expect(report.skills.find((skill) => skill.name === "no-comments")?.manualReason).toBe(
      review.manual.find((entry) => entry.name === "no-comments")?.reason,
    );
    expect(report.skills.find((skill) => skill.name === "architect")?.manualReason).toBeUndefined();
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
