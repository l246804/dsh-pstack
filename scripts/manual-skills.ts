import { fileURLToPath } from "node:url";
import { parseOptions } from "./lib/cli.ts";
import { auditManualSkills, readSkillDocumentsWithOverrides } from "./lib/manual-skills.ts";
import review from "./manual-skills.review.json" with { type: "json" };
import { MANUAL_SKILLS } from "../src/client/skills/catalogue.ts";

const { json, check } = parseOptions({ json: { type: "boolean" }, check: { type: "boolean" } });
const report = auditManualSkills(
  readSkillDocumentsWithOverrides(
    fileURLToPath(new URL("../native/pstack/skills", import.meta.url)),
    fileURLToPath(new URL("../src/pstack-overrides/pstack/skills", import.meta.url)),
  ),
  review,
  MANUAL_SKILLS,
);
if (json) console.log(JSON.stringify(report, null, 2));
else {
  for (const skill of report.skills) {
    const evidence = skill.workflowEvidence[0];
    const detail = skill.exclusion
      ? ` — ${skill.exclusion}`
      : evidence
        ? ` — ${evidence.path}:${evidence.line}`
        : "";
    const reason =
      skill.destination === "manual" && skill.manualReason ? ` — ${skill.manualReason}` : "";
    console.log(`${skill.destination.padEnd(10)} /${skill.name}${detail}${reason}`);
  }
  console.log(
    `\n${report.skills.length} bundled skills; ${report.skills.filter((skill) => skill.destination === "manual").length} manual entries.`,
  );
  for (const error of report.errors) console.error(error);
}
if (check && report.errors.length > 0) process.exitCode = 1;
