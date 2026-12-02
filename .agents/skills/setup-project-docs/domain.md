# Domain documents

Before exploring an area, read the root `GLOSSARY.md`. If `GLOSSARY-MAP.md` exists, follow its links to the glossaries for the contexts involved. Read relevant decisions in `docs/adr/` and, in a multi-context repo, in each affected context's own `docs/adr/`. If these documents do not yet exist, continue with the task.

Use the glossary's preferred terms in proposals, issues, and tests. When a word is missing, check whether an existing term already expresses the concept. Bring genuinely new or ambiguous language to `domain-modeling` during design. It creates a glossary when a term is settled and an ADR directory when a decision warrants a record.

If a proposal conflicts with a recorded choice, identify the record by its title or filename and explain what warrants reconsidering it.

Before finishing an implementation or review, check whether the work settled a new design trade-off or changed a recorded decision. For a new choice, use `domain-modeling` to decide whether to propose an ADR. When a new decision supersedes an old one, follow the skill's ADR format to replace the old record and explain why the old approach was dropped. A refactor that preserves the choice and its rationale needs no ADR edit.
