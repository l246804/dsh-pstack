# Decision-record conventions

When decision records are enabled, draft `<dir>/AGENTS.md` as the repository's authoritative format, scope, status, and search reference. Preserve established conventions, including whether acceptance means approval or implementation and when supersession takes effect. Register existing conventions by pointer when they already have an authoritative source. Use the defaults below only for a new convention; changing an existing lifecycle requires an explicit request.

For a new convention, include:

- The five-field header: `Status`, `Date`, `Scope`, `Implemented-by`, `Review`.
- The status/anchor pair rule and transitions, including immediate supersession by a new draft. A replaced `proposed` record retains `Implemented-by: -`; preserve its body rather than deleting or reverting it.
- Path renames are not decisions. Keep historical `Background`, `Decision`, `Alternatives`, and `Consequences` unchanged. Preserve the original `Implemented-by`. Update only live `Scope` and links. Add one migration or boundary record when old-to-new paths need to be discoverable.
- Before starting any repository task, read the headers of every `proposed` and `accepted` record, then select by `Scope` against the task and its affected paths and read the full text of relevant records. `accepted` records constrain current implementation; `proposed` records state the intended direction. When the task conflicts with a relevant record, report the conflict and obtain the user's direction before proceeding.
- Related-record search and classification before writing or substantially updating a record.
- `decision-write` as the entry rule for every record change.
- One `Scope` matcher shared by writing and auditing, including repository-relative paths and directory globs that cover descendants.
- `Superseded-by` with the replacing record path and one-line reason for every `superseded` record.

Adapt `decision-write`'s fallback template to the repository's language and conventions. Require a real implementation anchor to intersect `Scope` directly or through the evidenced rename mapping in [historical implementation paths](../../decision-write/references/scope.md#historical-implementation-paths), and include a path outside the decision directory at the implementation revision. When only clarifying an already implemented decision's body or relationships, use its verified implementation paths for coverage. Permit a record-only commit only through `decision-write`'s explicitly confirmed Land exception, and state that audits continue to report it.
