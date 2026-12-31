---
name: setup-project-docs
description: Set up a project's architecture guide and domain reading instructions, and copy the bundled domain-modeling skill into the project.
disable-model-invocation: true
---

# Set up project docs

## Explore

Read the root `AGENTS.md`, any existing architecture guide, and `docs/agents/domain.md`. Look for `GLOSSARY.md`, `GLOSSARY-MAP.md`, and both root and context-local `docs/adr/` directories.

Trace the main entry points and follow their calls across module boundaries. Use these observations to revise the existing architecture guide or draft `docs/architecture.md`. Describe what each major module owns and which other modules it depends on. Draw a diagram when a dependency or data flow is easier to follow visually.

## Agree on the layout

Summarize what you found. Default to one root glossary and one ADR directory. If workspace configuration or independently developed packages suggest several domain contexts, show how the contexts would be organized and ask which layout the user wants. An existing glossary map already answers that question.

Draft the architecture guide, the project's reading instructions in `docs/agents/domain.md` using [the domain guide template](domain.md), and the root pointers. Adapt the template to the agreed layout and actual paths. Show the drafts together and let the user confirm or edit them.

## Write

Create or update the project documentation section in the root `AGENTS.md`. The root needs only a short pointer for each topic, for example:

```md
- Before changing a module boundary, consult [the architecture guide](docs/architecture.md).
- At the start of a task, follow [the domain guide](docs/agents/domain.md) to find relevant terms and decisions. Before finishing, check whether any new or changed decision warrants an ADR.
```

Write the agreed documents and check that the root pointers resolve. Leave glossary entries and ADRs until project work settles a term or decision. Tell the user where to edit the architecture guide and the domain reading instructions.

## Sync the `domain-modeling` skill

Install the bundled `domain-modeling` skill into the project so teammates without the pstack plugin can load it. Locate the bundled copy in the pstack skills tree that contains this skill.

On every run, replace the project's `domain-modeling` skill with the bundled copy so plugin updates reach the project: replace any existing project copy as a whole, otherwise install it at `.agents/skills/domain-modeling/`. Leave other project skills untouched. Confirm the project copy matches the bundled skill and report where it landed.
