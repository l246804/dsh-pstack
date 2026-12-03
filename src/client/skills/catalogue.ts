/** Reviewed upstream descriptions. Update only after reviewing the translations and scenario copy. */
export const SKILL_GROUPS = ["understand", "clarify", "resume", "verify"] as const;

export const MANUAL_SKILLS = [
  {
    name: "how",
    group: "understand",
    description:
      'Use for "how does X work", code walkthroughs before changing something, and placement / ownership / layering questions ("where should this live", "which package owns this", "is this the right layer"). Explains subsystem architecture, runtime flow, onboarding mental models. Use why for motivation.',
  },
  {
    name: "teach",
    group: "understand",
    description:
      "Explain a body of work plainly so a person actually understands it. Runs the `how` and `why` skills and weaves what they find into one clear explanation. Use for 'teach me this', 'help me really understand X', 'explain this change or subsystem to me'.",
  },
  {
    name: "bro",
    group: "understand",
    description: "Restate the last message in plain human language, with no jargon.",
  },
  {
    name: "reframe",
    group: "clarify",
    description:
      "Teach the expert words for what the operator is building, borrow words from neighboring fields that solved the same problem, then rewrite their description with them. Use for /reframe.",
  },
  {
    name: "sharpen",
    group: "clarify",
    description: "Make a task deeper, not bigger, then rewrite the prompt. Use for /sharpen.",
  },
  {
    name: "in-your-own-words",
    group: "clarify",
    description:
      "Restate in your own words what you think the user's goals are and what problem they're trying to solve. Use for /in-your-own-words.",
  },
  {
    name: "recall",
    group: "resume",
    description:
      "Reconstruct your recent working context from your own chat history, live state, and the shared record (user reports, prior fixes, incidents), then hand back a tight current-state brief. Use for 'recall my work on X', 'catch me up', 'what have I been working on', 'where did I leave off', before starting or resuming work.",
  },
  {
    name: "reflect",
    group: "resume",
    description:
      "Mine the active transcript for durable learnings and route each to a concrete edit on an existing skill. Use when the user says reflect.",
  },
  {
    name: "correct",
    group: "resume",
    description:
      "Find the mistakes agents keep repeating in this repo and make each one impossible. Try architecture first, then types, then a lint whose error names the fix, then a test, and write docs last. Prove each check fails on a real past mistake. Repeat this each time the operator corrects you. Use for /correct.",
  },
  {
    name: "statechart",
    group: "verify",
    description:
      "Check a TLA+ model with TLC or a Lean 4 proof and draw it as Mermaid. Report shortest bug paths for TLA+, and plain-English lemma graphs, proof trees, gaps, failing steps, native code, and custom axioms for Lean 4. Use for /statechart.",
  },
] as const;

export type ManualSkillName = (typeof MANUAL_SKILLS)[number]["name"];
