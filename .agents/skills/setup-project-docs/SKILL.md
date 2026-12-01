---
name: setup-project-docs
description: Bootstrap architecture, glossary, decision-record conventions, and root agent-doc pointers; rerun to fill approved gaps.
disable-model-invocation: true
---

# Set up project docs

Create or complete living project documentation and its context pointers. Work within the user's authorized scope; obtain approval for proposed content when writing has not already been authorized.

| Piece | Answers | Default location |
|---|---|---|
| Architecture | What is the system now? | `docs/architecture.md` |
| Glossary | What is each concept called? | `docs/glossary.md` |
| Decision conventions | How are decisions recorded and found? | `docs/decisions/AGENTS.md` |
| Pointers | When should an agent open each document? | Root `AGENTS.md` |

## 1. Inventory the repository

Inspect root `AGENTS.md` and existing architecture and glossary documents. Resolve `<dir>` in this order:

1. Use a caller-supplied record or directory path.
2. Otherwise, resolve the decision pointer in root `AGENTS.md` under `## Project docs` when it points to an existing `<dir>/AGENTS.md`.
3. Otherwise, inspect `docs/decisions/`, `docs/adr/`, and `doc/adr/`.

Use the selected directory and read its `AGENTS.md` and `README.md` conventions when present. If several candidates remain, ask which is current and wait. When none exists, use the default location from the table.

Read build and workspace configuration, real directories, and entry points until every principal module has a source-backed responsibility. Finish with an outline for each proposed document and an explicit list of facts the repository cannot supply.

## 2. Resolve the scope

Present existing, missing, and proposed paths. Lead with recommendations for decisions the repository cannot supply:

- **Decision records:** recommend them when choices are costly to reverse; a small script or disposable prototype usually needs none. When declined, omit new decision conventions and their pointer; preserve any existing setup outside the requested changes.
- **Glossary:** include terms whose ambiguity affects naming or understanding. If none need clarification, skip a new glossary and its pointer. When useful, recommend one file; split only for separate bounded contexts.

Use the requested paths and scope when supplied. On a rerun, limit the work to missing pieces and stale pointers. Ask only about choices the repository and request cannot resolve; prepare the concrete drafts before requesting any remaining write approval.

## 3. Draft source-backed content

- **Architecture:** describe actual module responsibilities, boundaries, and entry points in the clearest concise form. Include dependency direction and extension points where demonstrated by the code. Keep rationale needed to understand current boundaries nearby; link existing decision records for detailed alternatives and history.
- **Glossary:** define the existing terms identified above, with no fixed quota or invented entries.
- **Decision conventions:** preserve established format and lifecycle semantics. When enabled, draft missing conventions in `<dir>/AGENTS.md` using [the decision-record conventions](references/decision-conventions.md). Leave real records to `decision-write`; create no placeholder record.

Present the resulting drafts together when write approval is still needed, and apply the approved set. Existing authorization for the identified work remains sufficient.

## 4. Write or update

Create or update exactly the approved paths, editing existing files in place. Keep one `## Project docs` block in root `AGENTS.md`, adapted to its language and actual paths:

```markdown
## Project docs

- Read `docs/architecture.md` before changing a module; update it when module boundaries or entry points change.
- Read `docs/glossary.md` when naming a concept; add terms when introducing concepts.
- Before starting any repository task, read `docs/decisions/AGENTS.md` and follow its search rules to read the records relevant to the task.
```

This block contains only document pointers. Include a template line only when its target is an approved document or an existing document the project uses. Add or update the approved pointers in place, using the root document's language and actual paths. Preserve existing valid pointers outside the approved changes, including project-specific documents. Remove a pointer only when its removal was approved. Leave decision status meanings and record-selection rules in the decision directory's `AGENTS.md`.

## 5. Verify and report

Confirm that every approved path was written or updated, root `AGENTS.md` contains one `## Project docs` block with only document pointers, and every pointer resolves to a retained document from the repository root. Report written, updated, and skipped paths with reasons. Report pointer changes without assuming when the host reloads agent instructions.
