import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { MANUAL_SKILLS } from "../client/skills/catalogue.ts";
import {
  auditManualSkills,
  readSkillDocumentsWithOverrides,
  screenSkills,
  type ManualSkillsReview,
} from "../../scripts/lib/manual-skills.ts";
import review from "../../scripts/manual-skills.review.json" with { type: "json" };

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const documents = readSkillDocumentsWithOverrides(
  fileURLToPath(new URL("../../native/pstack/skills", import.meta.url)),
  fileURLToPath(new URL("../../src/pstack-overrides/pstack/skills", import.meta.url)),
);
const audit = (changed = documents, changedReview: ManualSkillsReview = review) =>
  auditManualSkills(changed, changedReview, MANUAL_SKILLS);
const change = (path: string, edit: (text: string) => string) =>
  documents.map((doc) => (doc.path === path ? { ...doc, text: edit(doc.text) } : doc));
const withoutKey = (record: Readonly<Record<string, string>>, key: string) =>
  Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
const newSkill = {
  path: "new-skill/SKILL.md",
  text: "---\nname: new-skill\ndescription: A new skill.\n---\n",
};

describe("manual skill review audit", () => {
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

  it("passes the bundled review with accepted and rejected covering every bundled skill", () => {
    const report = audit();
    const reviewedCount = Object.keys(review.accepted).length + Object.keys(review.rejected).length;
    expect(report.errors).toEqual([]);
    expect(report.skills).toHaveLength(reviewedCount);
    expect(report.skills.filter((skill) => skill.menuDecision === "rejected")).toHaveLength(
      reviewedCount - MANUAL_SKILLS.length,
    );
    expect(report.routingDigest).toBe(review.routingDigest);
  });

  it("carries menuDecision and the recorded reason into report rows", () => {
    const report = audit();
    expect(report.skills.find((skill) => skill.name === "poteto-mode")).toMatchObject({
      menuDecision: "accepted",
      reason: review.accepted["poteto-mode"],
    });
    expect(report.skills.find((skill) => skill.name === "architect")).toMatchObject({
      menuDecision: "rejected",
      reason: review.rejected["architect"],
    });
  });

  it("allows a skill mentioned under poteto-mode to be accepted and keeps its mentions as facts", () => {
    const skill = audit().skills.find((entry) => entry.name === "no-comments");
    expect(skill).toMatchObject({ menuDecision: "accepted" });
    expect(skill?.potetoModeMentions.length).toBeGreaterThan(0);
    expect(skill?.potetoModeMentions[0]?.path).toMatch(/^poteto-mode\//u);
  });

  it("shows reviewed indirect evidence separately from the menu decision", () => {
    const report = audit();
    const skill = report.skills.find((entry) => entry.name === "typescript-best-practices");
    expect(skill).toMatchObject({ menuDecision: "rejected" });
    expect(skill?.indirectEvidence).toEqual([
      expect.objectContaining({ path: "principle-type-system-discipline/SKILL.md" }),
    ]);
    const removed = audit(
      change("principle-type-system-discipline/SKILL.md", (text) =>
        text.replace("**typescript-best-practices**", "syntax guidance"),
      ),
    );
    expect(removed.errors).toEqual(
      expect.arrayContaining([expect.stringContaining("Indirect route needs")]),
    );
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
    expect(report.errors.some((error) => error.includes("scripts/manual-skills.review.json"))).toBe(
      true,
    );
  });

  it("rejects a skill missing from both accepted and rejected", () => {
    const report = audit(documents, { ...review, accepted: withoutKey(review.accepted, "bro") });
    expect(report.errors).toContain(
      "bro: missing menu review decision; add it to accepted or rejected in scripts/manual-skills.review.json",
    );
    expect(report.skills.find((skill) => skill.name === "bro")).toMatchObject({
      menuDecision: "unreviewed",
    });
  });

  it("rejects a skill present in both accepted and rejected", () => {
    const report = audit(documents, {
      ...review,
      rejected: { ...review.rejected, bro: "重复决定" },
    });
    expect(report.errors).toContain(
      "bro: cannot be in both accepted and rejected in scripts/manual-skills.review.json",
    );
  });

  it("rejects unknown skill names in accepted and rejected", () => {
    const accepted = audit(documents, {
      ...review,
      accepted: { ...review.accepted, "missing-skill": "x" },
    });
    expect(accepted.errors).toContain(
      "Accepted skill missing-skill is not a bundled skill; remove it from scripts/manual-skills.review.json",
    );
    const rejected = audit(documents, {
      ...review,
      rejected: { ...review.rejected, "missing-skill": "x" },
    });
    expect(rejected.errors).toContain(
      "Rejected skill missing-skill is not a bundled skill; remove it from scripts/manual-skills.review.json",
    );
  });

  it("rejects an empty reason in either map", () => {
    const accepted = audit(documents, {
      ...review,
      accepted: { ...review.accepted, bro: "   " },
    });
    expect(accepted.errors).toContain(
      "bro: add an accepted reason in scripts/manual-skills.review.json",
    );
    const rejected = audit(documents, {
      ...review,
      rejected: { ...review.rejected, architect: "\t" },
    });
    expect(rejected.errors).toContain(
      "architect: add a rejected reason in scripts/manual-skills.review.json",
    );
  });

  it("requires accepted and MANUAL_SKILLS to agree in both directions", () => {
    const acceptedExtra = audit(documents, {
      ...review,
      accepted: { ...review.accepted, architect: "被误放进 accepted" },
      rejected: withoutKey(review.rejected, "architect"),
    });
    expect(acceptedExtra.errors).toContain(
      "architect: in accepted of scripts/manual-skills.review.json but missing from src/client/skills/catalogue.ts",
    );

    const acceptedMissing = withoutKey(review.accepted, "bro");
    const movedToRejected = audit(documents, {
      ...review,
      accepted: acceptedMissing,
      rejected: { ...review.rejected, bro: "被误放进 rejected" },
    });
    expect(movedToRejected.errors).toContain(
      "bro: in src/client/skills/catalogue.ts but not in accepted of scripts/manual-skills.review.json",
    );
    const unmentioned = audit(documents, { ...review, accepted: acceptedMissing });
    expect(unmentioned.errors).toContain(
      "bro: in src/client/skills/catalogue.ts but not in accepted of scripts/manual-skills.review.json",
    );
    expect(unmentioned.errors).toContain(
      "bro: missing menu review decision; add it to accepted or rejected in scripts/manual-skills.review.json",
    );
  });

  it("rejects a manual skill whose user-invocable is false", () => {
    expect(
      audit(
        change("bro/SKILL.md", (text) =>
          text.replace("name: bro", "name: bro\nuser-invocable: false"),
        ),
      ).errors,
    ).toContain(
      "bro: user-invocable: false cannot stay in the manual picker; remove it from src/client/skills/catalogue.ts or restore user-invocable.",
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

  it("rejects duplicate manual skill entries", () => {
    expect(
      auditManualSkills(documents, review, [...MANUAL_SKILLS, MANUAL_SKILLS[0]!]).errors,
    ).toContain("Duplicate manual skill entries");
  });
});

describe("screenSkills pre-screen", () => {
  it("excludes user-invocable: false with that reason", () => {
    const changed = change("bro/SKILL.md", (text) =>
      text.replace("name: bro", "name: bro\nuser-invocable: false"),
    );
    const skill = screenSkills(changed).skills.find((entry) => entry.name === "bro");
    expect(skill).toMatchObject({ userInvocable: false });
    expect(skill?.screen.decision).toBe("exclude");
    expect(skill?.screen.reason).toContain("user-invocable: false");
  });

  it("excludes principle-* clauses without citing disable-model-invocation", () => {
    const skill = screenSkills(documents).skills.find(
      (entry) => entry.name === "principle-laziness-protocol",
    );
    expect(skill?.screen.decision).toBe("exclude");
    expect(skill?.screen.reason).toContain("Principles");
    expect(skill?.screen.reason).not.toContain("disable-model-invocation");
    expect(skill?.disableModelInvocation).toBe(true);
  });

  it("leaves ordinary skills in review with mention facts in the reason", () => {
    const report = screenSkills(documents);
    const ordinary = report.skills.filter(
      (skill) => skill.userInvocable && !skill.name.startsWith("principle-"),
    );
    const clauses = report.skills.filter(
      (skill) => !skill.userInvocable || skill.name.startsWith("principle-"),
    );
    expect(ordinary.every((skill) => skill.screen.decision === "review")).toBe(true);
    expect(clauses.every((skill) => skill.screen.decision === "exclude")).toBe(true);

    const architect = report.skills.find((skill) => skill.name === "architect")!;
    expect(architect.potetoModeMentions.length).toBeGreaterThan(0);
    const first = architect.potetoModeMentions[0]!;
    expect(architect.screen.reason).toContain(`${first.path}:${first.line}`);

    const bro = report.skills.find((skill) => skill.name === "bro");
    expect(bro?.potetoModeMentions).toEqual([]);
    expect(bro?.screen.reason).toContain("poteto-mode/");
  });

  it("does not treat disableModelInvocation as an exclusion reason", () => {
    const changed = change("bro/SKILL.md", (text) =>
      text.replace("disable-model-invocation: true", "disable-model-invocation: false"),
    );
    const skill = screenSkills(changed).skills.find((entry) => entry.name === "bro");
    expect(skill?.disableModelInvocation).toBe(false);
    expect(skill?.screen.decision).toBe("review");
  });

  it("flags a newly added skill for review even when poteto-mode mentions it", () => {
    const helpOnly = [
      ...change("poteto-help/SKILL.md", (text) => `${text}\nTry /new-skill.\n`),
      newSkill,
    ];
    expect(
      screenSkills(helpOnly).skills.find((skill) => skill.name === "new-skill")?.screen.decision,
    ).toBe("review");

    const workflowMention = [
      ...change("poteto-mode/SKILL.md", (text) => `${text}\nTry /new-skill.\n`),
      newSkill,
    ];
    const screened = screenSkills(workflowMention).skills.find(
      (skill) => skill.name === "new-skill",
    );
    expect(screened?.screen.decision).toBe("review");
    expect(screened?.potetoModeMentions).toHaveLength(1);

    const report = auditManualSkills(workflowMention, review, MANUAL_SKILLS);
    expect(report.errors).toContain(
      "new-skill: missing menu review decision; add it to accepted or rejected in scripts/manual-skills.review.json",
    );
    expect(report.skills.find((skill) => skill.name === "new-skill")?.menuDecision).toBe(
      "unreviewed",
    );
  });

  it("surfaces unmapped principle title warnings without failing pre-screen", () => {
    const changed = change("poteto-mode/SKILL.md", (text) =>
      text.replace("- **Laziness Protocol.**", "- **Unmapped Principle.**"),
    );
    const report = screenSkills(changed);
    expect(report.warnings).toEqual([
      expect.stringContaining("Unknown principle title mapping: Unmapped Principle."),
    ]);
    expect(
      report.skills.find((skill) => skill.name === "principle-laziness-protocol")?.screen.decision,
    ).toBe("exclude");
  });
});

describe("manual skills CLI", () => {
  it("prints all bundled skills from --screen --json as review or exclude", () => {
    const output = execFileSync(
      process.execPath,
      ["scripts/manual-skills.ts", "--screen", "--json"],
      {
        cwd: ROOT,
        encoding: "utf8",
      },
    );
    const report = JSON.parse(output) as {
      skills: { name: string; screen: { decision: string } }[];
    };
    expect(report.skills.map((skill) => skill.name)).toEqual(
      screenSkills(documents).skills.map((skill) => skill.name),
    );
    expect(
      report.skills.every(
        (skill) => skill.screen.decision === "exclude" || skill.screen.decision === "review",
      ),
    ).toBe(true);
  });

  it("exits zero on --check for the shipped review", () => {
    expect(() =>
      execFileSync(process.execPath, ["scripts/manual-skills.ts", "--check"], {
        cwd: ROOT,
        encoding: "utf8",
      }),
    ).not.toThrow();
  });

  it("prints each row's decision reason and the Routing digest in the text audit report", () => {
    const output = execFileSync(process.execPath, ["scripts/manual-skills.ts"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    expect(output).toContain(`Routing digest: ${review.routingDigest}`);
    expect(output).toMatch(/^accepted\s+\/no-comments — .+$/mu);
  });

  it("exits with status 1 and review errors on stderr instead of crashing on unknown review names", () => {
    const dir = mkdtempSync(join(tmpdir(), "manual-skills-cli-"));
    try {
      cpSync(join(ROOT, "scripts"), join(dir, "scripts"), { recursive: true });
      for (const entry of ["native", "src", "node_modules"]) {
        symlinkSync(join(ROOT, entry), join(dir, entry), "dir");
      }
      writeFileSync(
        join(dir, "scripts/manual-skills.review.json"),
        JSON.stringify({
          ...review,
          accepted: { ...review.accepted, "missing-skill": "ghost" },
        }),
      );
      const result = spawnSync(
        process.execPath,
        [join(dir, "scripts/manual-skills.ts"), "--check"],
        { cwd: dir, encoding: "utf8" },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Accepted skill missing-skill is not a bundled skill");
      expect(result.stderr).not.toContain("TypeError");
      expect(result.stdout).toContain(`Routing digest: ${review.routingDigest}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
