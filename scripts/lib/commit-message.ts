const CONVENTIONAL = /^[a-z][a-z0-9-]*(?:\([^()\s]+\))?!?: \S/;
const PASSTHROUGH = /^(?:Merge |Revert "|fixup! |squash! |amend! )/;

/** Returns what is wrong with a commit message subject, or undefined when it is valid. */
export function commitSubjectProblem(message: string): string | undefined {
  const text = message.charCodeAt(0) === 0xfeff ? message.slice(1) : message;
  const subject =
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line !== "" && !line.startsWith("#")) ?? "";
  if (subject === "") return "Commit message has no subject.";
  if (PASSTHROUGH.test(subject)) return undefined;
  if (/^![a-z]/.test(subject)) {
    return `Commit subject "${subject}" uses the !type: form. Use type!: for breaking changes, for example "feat!: ...".`;
  }
  if (!CONVENTIONAL.test(subject)) {
    return `Commit subject "${subject}" must follow Conventional Commits, for example "fix(scope): summary"; breaking changes use "type!:".`;
  }
  return undefined;
}
