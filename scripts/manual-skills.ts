import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseOptions } from "./lib/cli.ts";
import {
  auditManualSkills,
  type ManualSkillsReview,
  readSkillDocumentsWithOverrides,
  screenSkills,
} from "./lib/manual-skills.ts";
import { MANUAL_SKILLS } from "../src/client/skills/catalogue.ts";

const { json, check, screen } = parseOptions({
  json: { type: "boolean" },
  check: { type: "boolean" },
  screen: { type: "boolean" },
});
const documents = readSkillDocumentsWithOverrides(
  fileURLToPath(new URL("../native/pstack/skills", import.meta.url)),
  fileURLToPath(new URL("../src/pstack-overrides/pstack/skills", import.meta.url)),
);

if (screen) {
  const report = screenSkills(documents);
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    for (const skill of report.skills) {
      console.log(`${skill.screen.decision.padEnd(8)} /${skill.name} — ${skill.screen.reason}`);
    }
    const excluded = report.skills.filter((skill) => skill.screen.decision === "exclude").length;
    console.log(
      `\n${report.skills.length} bundled skills; ${excluded} exclude; ${report.skills.length - excluded} review.`,
    );
  }
} else {
  const review = JSON.parse(
    readFileSync(new URL("./manual-skills.review.json", import.meta.url), "utf8"),
  ) as ManualSkillsReview;
  const report = auditManualSkills(documents, review, MANUAL_SKILLS);
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    for (const skill of report.skills) {
      console.log(
        `${skill.menuDecision.padEnd(10)} /${skill.name}${skill.reason ? ` — ${skill.reason}` : ""}`,
      );
    }
    console.log(
      `\n${report.skills.length} bundled skills; ${report.skills.filter((skill) => skill.menuDecision === "accepted").length} accepted; ${report.skills.filter((skill) => skill.menuDecision === "rejected").length} rejected.`,
    );
    for (const error of report.errors) console.error(error);
  }
  if (check && report.errors.length > 0) process.exitCode = 1;
}
