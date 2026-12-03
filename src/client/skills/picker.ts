import type { InputActions, InputState } from "@deepseek-ai/dsh-client-ui-conversation/client";
import type { Translate } from "../locales/index.ts";
import type { SkillsKey } from "../locales/skills.ts";
import { MANUAL_SKILLS, type ManualSkillName } from "./catalogue.ts";

export function matchingSkills(query: string, t: Translate<SkillsKey>) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/u);
  return MANUAL_SKILLS.filter((skill) => {
    const text = [
      `/${skill.name}`,
      t(`${skill.name}.label`),
      t(`${skill.name}.title`),
      t(`${skill.name}.description`),
      t(`group.${skill.group}`),
    ]
      .join(" ")
      .toLocaleLowerCase();
    return terms.every((term) => text.includes(term));
  });
}

/** Insert at the leading command position without flattening references or replacing the draft. */
export function insertManualSkill(
  name: ManualSkillName,
  input: InputState,
  actions: InputActions,
): boolean {
  if (input.phase !== "plain") return false;
  const leading = MANUAL_SKILLS.find(
    (skill) =>
      input.draft.startsWith(`/${skill.name}`) &&
      (input.draft.length === skill.name.length + 1 ||
        /\s/u.test(input.draft[skill.name.length + 1]!)),
  );
  const tokenEnd = leading === undefined ? 0 : leading.name.length + 1;
  const separator = leading === undefined ? " " : (input.draft[tokenEnd] ?? " ");
  // Replace an existing separator too so the caret lands after it, ready for a question.
  const end = tokenEnd + (leading !== undefined && tokenEnd < input.draft.length ? 1 : 0);
  return actions.insertText(`/${name}${separator}`, { start: 0, end, draftRev: input.draftRev });
}
