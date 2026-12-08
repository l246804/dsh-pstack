import { fileURLToPath } from "node:url";
import { auditManualSkills, readSkillDocumentsWithOverrides } from "./lib/manual-skills.ts";
import review from "./manual-skills.review.json" with { type: "json" };
import { MANUAL_SKILLS } from "../src/client/skills/catalogue.ts";

const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--json" && arg !== "--check")) {
  throw new Error("Usage: vpx scripts/manual-skills.ts [--json] [--check]");
}
const report = auditManualSkills(
  readSkillDocumentsWithOverrides(
    fileURLToPath(new URL("../native/pstack/skills", import.meta.url)),
    fileURLToPath(new URL("../src/pstack-overrides/pstack/skills", import.meta.url)),
  ),
  review,
  MANUAL_SKILLS,
);
if (args.includes("--json")) console.log(JSON.stringify(report, null, 2));
else {
  for (const skill of report.skills) {
    const evidence = skill.workflowEvidence[0];
    console.log(
      `${skill.destination.padEnd(10)} /${skill.name}${skill.exclusion ? ` — ${skill.exclusion}` : evidence ? ` — ${evidence.path}:${evidence.line}` : ""}`,
    );
  }
  console.log(
    `\n${report.skills.length} bundled skills; ${report.skills.filter((skill) => skill.destination === "manual").length} manual entries.`,
  );
  for (const error of report.errors) console.error(error);
}
if (args.includes("--check") && report.errors.length > 0) process.exitCode = 1;
