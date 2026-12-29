export const SKILL_GROUPS = ["start", "understand", "clarify", "resume", "verify"] as const;

export const MANUAL_SKILLS = [
  {
    name: "poteto-mode",
    group: "start",
    description:
      "poteto's agent style for concise, detailed responses, deliberate subagents, unslopped prose, simple code, and verified work. Use for poteto, /poteto-mode, or requests to work in this style.",
  },
  {
    name: "poteto-help",
    group: "start",
    description:
      "Guides users through pstack setup, /poteto-mode, and picking the skill, playbook, or principle for a task. Type /poteto-help with a question.",
  },
  {
    name: "setup-pstack",
    group: "start",
    description:
      "Configure pstack role models in DeepSeek Harness. Use for /setup-pstack, choosing models or reasoning efforts for roles, or finding the shared budget settings.",
  },
  {
    name: "how",
    group: "understand",
    description:
      'Use for "how does X work", code walkthroughs before changing something, and placement / ownership / layering questions ("where should this live", "which package owns this", "is this the right layer"). Explains subsystem architecture, runtime flow, onboarding mental models. Use why for motivation.',
  },
  {
    name: "why",
    group: "understand",
    description:
      "Use for 'why does X work this way', 'why we picked Y', design rationale, regressions, postmortems, or data-backed thresholds. Returns a cited read on decisions and tradeoffs. Use how for runtime behavior.",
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
    name: "ketchup",
    group: "resume",
    description:
      "Catch the user up on what changed in this chat since their last message, in plain words and small visuals. List every item waiting on them with what they need to decide it from the reply alone. Use for /ketchup.",
  },
  {
    name: "ketchup-video",
    group: "resume",
    description:
      "Catch the user up like /ketchup, with a short subtitled video of slides for what happened and the waiting calls as text under it. Use for /ketchup-video.",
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
    name: "automate-me",
    group: "resume",
    description:
      'Use for "automate me", "create/update/refresh my -mode skill", "turn/capture my preferences or working style into a skill", or wanting agents to follow how the user works. Drafts or revises a personal -mode skill via create-skill + unslop, optionally pulling fresh evidence from recent transcripts.',
  },
  {
    name: "blast-radius",
    group: "verify",
    description:
      "Find what a change could break somewhere else before it ships, beyond the diff, and prove the one fact it's safe because of by running real code instead of writing it up. Use for 'blast radius of X', 'what could this break', or reviewing a small diff you don't trust.",
  },
  {
    name: "no-prose",
    group: "verify",
    description:
      "Audit unstructured agent-facing prose, replace enforceable rules with code, types, lints, and tests, and prune remaining text by blinded ablation. Use for /no-prose.",
  },
  {
    name: "no-comments",
    group: "verify",
    description:
      "Spawn Comment Sicko, fix accepted findings, and offer encodings for claimed constraints.",
  },
  {
    name: "create-verification-skill",
    group: "verify",
    description:
      'Generate a project-local verification skill that drives your app the way a user does — any language, framework, or platform. Use for /create-verification-skill, "make a control skill for this repo", or when a project has no scripted way to prove UI/CLI/service behavior.',
  },
  {
    name: "maintain-verification-skill",
    group: "verify",
    description:
      'Periodic pass that keeps a project\'s verification skill and feature map honest: parallel source readers per feature, one live session driving every feature, at most one PR of proven corrections. Use for /maintain-verification-skill or "audit the verify skill".',
  },
  {
    name: "create-formal-verification-skill",
    group: "verify",
    description:
      'Generate a project-local skill that formally verifies the code where a bug costs the most and tests reach the least, in any language, with whichever verification tool fits. Use for /create-formal-verification-skill, "model-check this race", "prove this invariant", or when concurrency, retries, state machines, parsers, or unsafe code need more than tests.',
  },
  {
    name: "maintain-formal-verification-skill",
    group: "verify",
    description:
      'Bring a project\'s formal verification back in line with the code after the code changes: find the commits that touched verified code, update the model, harness, or properties to describe the code as it is now, rerun, and say whether each failure is drift in the verification or a bug in the code. Use for /maintain-formal-verification-skill, "is the model still true to the code", or after merges and refactors that touched verified code without rechecking it.',
  },
  {
    name: "statechart",
    group: "verify",
    description:
      "Check a TLA+ model with TLC or a Lean 4 proof and draw it as Mermaid. Report shortest bug paths for TLA+, and plain-English lemma graphs, proof trees, gaps, failing steps, native code, and custom axioms for Lean 4. Use for /statechart.",
  },
] as const;

export type ManualSkillName = (typeof MANUAL_SKILLS)[number]["name"];
