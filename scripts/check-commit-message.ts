import { readFileSync } from "node:fs";

import { commitSubjectProblem } from "./lib/commit-message.ts";

const file = process.argv[2];
if (file === undefined || file === "") {
  console.error("Usage: vpx scripts/check-commit-message.ts <commit-message-file>");
  process.exit(2);
}
let message: string;
try {
  message = readFileSync(file, "utf8");
} catch (error) {
  console.error(
    `Cannot read commit message file ${file}: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(2);
}
const problem = commitSubjectProblem(message);
if (problem !== undefined) {
  console.error(problem);
  process.exit(1);
}
