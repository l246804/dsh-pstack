import type { InputActions, InputState } from "@deepseek-ai/dsh-client-ui-conversation/client";
import { describe, expect, it, vi } from "vite-plus/test";
import { skills } from "../client/locales/skills.ts";
import { MANUAL_SKILLS, SKILL_GROUPS } from "../client/skills/catalogue.ts";
import { insertManualSkill, matchingSkills } from "../client/skills/picker.ts";

function draft(text: string, phase: InputState["phase"] = "plain") {
  const state = {
    draft: text,
    draftRev: 7,
    phase,
    attachmentIds: [],
    occurrences: [],
    queue: [],
  } satisfies InputState;
  const actions = {
    insertText: vi.fn((insert, span) => {
      if (span.draftRev !== state.draftRev) return false;
      state.draft = state.draft.slice(0, span.start) + insert + state.draft.slice(span.end);
      return true;
    }),
    captureInsertion: vi.fn(() => ({ start: 4, end: text.length, draftRev: 7 })),
    setDraft: vi.fn(),
    persistDraft: vi.fn(),
    insertQuote: vi.fn(),
    addAttachments: vi.fn(),
    removeAttachment: vi.fn(),
    pruneAttachments: vi.fn(),
    submit: vi.fn(),
  } satisfies InputActions;
  return { state, actions };
}

describe("manual skill selection", () => {
  it("keeps every manual skill inside a declared group", () => {
    const groups = new Set<string>(SKILL_GROUPS);
    expect(new Set(SKILL_GROUPS).size).toBe(SKILL_GROUPS.length);
    expect(MANUAL_SKILLS.map((skill) => skill.group).filter((group) => !groups.has(group))).toEqual(
      [],
    );
    expect(new Set(MANUAL_SKILLS.map((skill) => skill.group))).toEqual(new Set(SKILL_GROUPS));
  });

  it("starts the menu with the start group in a fixed order", () => {
    expect(SKILL_GROUPS[0]).toBe("start");
    expect(
      MANUAL_SKILLS.filter((skill) => skill.group === "start").map((skill) => skill.name),
    ).toEqual(["poteto-mode", "poteto-help", "setup-pstack"]);
  });

  it("finds commands, localized purposes, descriptions and groups", () => {
    const t = (key: keyof typeof skills.zh) => skills.zh[key];
    const english = (key: keyof typeof skills.en) => skills.en[key];
    expect(matchingSkills("/HOW", t).map((s) => s.name)).toEqual(["how"]);
    expect(matchingSkills("how", t).map((s) => s.name)).toContain("how");
    expect(matchingSkills("专业术语 重写需求", t).map((s) => s.name)).toEqual(["reframe"]);
    expect(matchingSkills("精简智能体指引", t).map((s) => s.name)).toEqual(["no-prose"]);
    expect(matchingSkills("methods and checks", english).map((s) => s.name)).toEqual(["sharpen"]);
    expect(matchingSkills("TLC", t).map((s) => s.name)).toEqual(["statechart"]);
    expect(matchingSkills("恢复上下文", t).map((s) => s.name)).toEqual([
      "recall",
      "ketchup",
      "ketchup-video",
      "reflect",
      "correct",
      "automate-me",
    ]);
    expect(matchingSkills("决策动机", t).map((s) => s.name)).toEqual(["why"]);
    expect(matchingSkills("回顾会话进展", t).map((s) => s.name)).toEqual(["ketchup"]);
    expect(matchingSkills("  ", t)).toEqual(MANUAL_SKILLS);
    expect(matchingSkills("no matching scenario", t)).toEqual([]);
  });

  it("prefixes the question and leaves attachment and reference operations untouched", () => {
    const { state, actions } = draft("解释 @src/index.ts\n的调用流程");
    expect(insertManualSkill("how", state, actions)).toBe(true);
    expect(state.draft).toBe("/how 解释 @src/index.ts\n的调用流程");
    expect(actions.setDraft).not.toHaveBeenCalled();
    expect(actions.removeAttachment).not.toHaveBeenCalled();
    expect(actions.submit).not.toHaveBeenCalled();
  });

  it("switches a previously selected skill while keeping its question", () => {
    const { state, actions } = draft("/how explain this module");
    expect(insertManualSkill("teach", state, actions)).toBe(true);
    expect(state.draft).toBe("/teach explain this module");
    expect(insertManualSkill("teach", state, actions)).toBe(true);
    expect(state.draft).toBe("/teach explain this module");
  });

  it("adds the argument separator to an empty draft", () => {
    const { state, actions } = draft("");
    expect(insertManualSkill("bro", state, actions)).toBe(true);
    expect(state.draft).toBe("/bro ");
  });

  it("keeps a multiline question when switching skills", () => {
    const { state, actions } = draft("/how\nexplain this module");
    expect(insertManualSkill("teach", state, actions)).toBe(true);
    expect(state.draft).toBe("/teach\nexplain this module");
  });

  it("refuses an existing command claim and in-flight submission", () => {
    for (const phase of ["claimed", "adjudicating", "submitting", "sending"] as const) {
      const { state, actions } = draft("original", phase);
      expect(insertManualSkill("how", state, actions)).toBe(false);
      expect(actions.insertText).not.toHaveBeenCalled();
    }
  });

  it("does not overwrite a draft that changed after the menu rendered", () => {
    const { state, actions } = draft("old question");
    const rendered = { ...state };
    state.draft = "new question";
    state.draftRev++;
    expect(insertManualSkill("how", rendered, actions)).toBe(false);
    expect(state.draft).toBe("new question");
  });
});
