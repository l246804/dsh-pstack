---
name: decision-write
description: Write, update, land, or supersede decision records when requested or required by project conventions. Follow the project's lifecycle and verify implementation claims.
---

# Write or update a decision record

Deliver one settled choice as a verified record and evidence report. All record edits go through this skill; `decision-audit` only reports.

## Entry rule

Use this skill for record work requested by the user or required by the project's documented conventions. A normal implementation request or an existing directory alone does not authorize adding decision records. Otherwise continue the requested work without creating records or initializing a documentation system.

## Locate the records

Resolve `<dir>` in this order:

1. Use a caller-supplied record or directory path.
2. Otherwise, resolve the decision pointer in root `AGENTS.md` under `## Project docs` when it points to an existing `<dir>/AGENTS.md`.
3. Otherwise, inspect `docs/decisions/`, `docs/adr/`, and `doc/adr/`.

Use the selected directory, follow its naming convention, and read its `AGENTS.md` and `README.md` conventions when present. If several candidates remain, ask which is current and wait. If none exists, report that no decision directory was found, suggest `/setup-project-docs`, and stop.

`AGENTS.md` and `README.md` are conventions, not records; exclude both from searches, classification, and updates.

## Select the conventions

Use the project's documented record format, status meanings, supersession timing, and scope rules. Existing templates and records establish the format when no written format is available; status semantics need explicit evidence. The five-field format and lifecycle below are defaults for a project without an established convention, not a migration requirement.

Apply the workflow using the project's equivalent fields and sections. If `accepted` means approval rather than implementation, update it from approval evidence; require landing evidence only for an implementation claim or anchor. Preserve fields the project uses and skip checks for concepts it does not track. Ask about unclear semantics only when they block the requested edit; report the selected convention and any unverified checks.

## Choose the mode

- **Draft:** no record owns this decision, a new record replaces an old one, or an existing record needs substantive body or relationship updates. Duplicate and overlapping dispositions stay in Draft; explicit status-field updates use Land. Do steps 1–5, resolve any remaining authorization in step 6, then write and report with step 7.
- **Land:** the user explicitly asks to mark an existing record `accepted` or update its status fields. Read the full target record, then do steps 4, 5, and 7. A record path plus `accepted` is sufficient input; an authorized repair of a reported status finding also selects Land. Without a path, list records whose `Scope` matches the landed change and ask which to update. For a Review-only update, preserve `Status` and `Implemented-by`, skip steps 4 and 5, and report with step 7.

## Path-only maintenance

A path or directory rename is not a new decision. Leave `Background`, `Decision`, `Alternatives`, and `Consequences` in an existing record unchanged. Keep its original `Implemented-by`. Update only the `Scope` and links used for routing. When readers need an old-to-new path map, add one migration or boundary record. Mark the old record `superseded` only when the decision itself changed. For an authorized rename, update and verify those paths directly; skip choice discovery and the Draft approval gate.

Verify the retained anchor against the updated scope using [historical implementation paths](references/scope.md#historical-implementation-paths), and report the rename evidence.

## 1. Establish the choice

Obtain all three from the change and discussion; ask only about missing items and wait:

- **Goal:** the problem this decision answers.
- **Constraint:** the boundary that eliminates an option.
- **Alternative:** an option actually rejected, or the explicit fact that only one candidate was considered.

## 2. Find related records

Search for distinctive terms from the topic, affected modules, and alternatives:

```bash
grep -ril --exclude=AGENTS.md --exclude=README.md \
  -e "<keyword-1>" -e "<keyword-2>" <dir>/*.md
```

Read each hit through its first `## ` heading; read the body only when the header cannot distinguish its disposition or cannot supply the content needed for an update. Tighten broad searches rather than reading the whole directory. Classify every hit:

- **Duplicate:** the existing record owns this decision. Update it instead of writing a second one.
- **Replaced:** draft the new record and cross-link both records. Include the old record's supersession in the approval gate.
- **Overlapping:** keep both, cross-link them, and reconcile changed facts.
- **Unrelated:** leave it unchanged.
- **Unresolved:** carry the relationship and human question into the report.

This step is complete when every hit has a disposition and every resulting edit is explicit.

## 3. Draft the record

Follow the selected project convention, including heading language. When no established format exists, use:

```markdown
# Decision: <one-line title>

Status: proposed | accepted | superseded
Date: YYYY-MM-DD
Scope: <glob>[, <glob>...]
Implemented-by: <PR #N | commit:SHA | ->
Review: YYYY-MM-DD
Superseded-by: <record path> — <one-line reason>   (only when Status is superseded)

## Background
## Decision
## Alternatives
## Consequences
```

Write `Background` independently of the chosen solution. For an accepted record, write `Decision` in the present tense. Give every considered alternative its own paragraph and rejection reason; when there was only one candidate, state that fact.

## 4. Set status and verify the anchor

Under the default convention, `Status` and `Implemented-by` are one pair. Select the row supported by evidence and write both fields together:

| Evidence | Status | Implemented-by |
|---|---|---|
| No verified landing anchor | `proposed` | `-` |
| `PR #N` is `MERGED` | `accepted` | `PR #N` |
| `commit:SHA` is an ancestor of the default branch | `accepted` | `commit:SHA` |
| Confirmed record-only exception | `accepted` | `commit:<record-commit>` |
| Replaced by a newer draft | `superseded` | Keep the existing value |

A new record stays `proposed` until it lands. `Implemented-by` identifies the implementing change, including an earlier implementation for a retrospective record; a record-only commit requires the confirmed exception. Prefer a merged PR in a squash-merged repository.

For Land without an anchor, or the record-only exception, read [Find and verify the implementation](references/land.md) before editing. For any other proposed anchor, use that reference's verification procedure without its discovery steps.

Resolve `<base>` as the repository's default branch when a commit anchor or base-relative scope check needs it, and report the selected ref. Verify every anchor. In Draft, unavailable required evidence leaves a new record `proposed` + `-`; in Land, stop and report without editing. If an existing `accepted` record's anchor fails verification, stop and report it rather than silently demoting it. Change only fields required by evidence; advancing `Review` alone leaves status unchanged.

When a new draft replaces an old record, set the old record to `superseded` in the same approved edit set, even when it was `accepted`. Keep its body and anchor, add the cross-link, and write `Superseded-by: <new record path> — <one-line reason>` below `Review`. Ask for a missing reason and wait. A `proposed` old record keeps `Implemented-by: -`.

## 5. Check scope covers the change

For the default `Scope` syntax, use [Match Scope paths](references/scope.md), including its historical-path procedure for implementation evidence. Otherwise use the selected project's scope rules. The confirmed record-only fallback skips this check and reports the exception. Caller-supplied `scope` paths take precedence for this coverage check; they do not replace anchor verification.

Otherwise, for Land with a verified implementation, or Draft that only clarifies an already implemented decision's body or relationships, use the [implementation paths](references/land.md#implementation-paths) verified in step 4.

For a Draft that introduces or changes the decision, use the corresponding current work; an older anchor does not prove the new choice. Collect base-relative commits and uncommitted changes:

```bash
git diff --name-only "$(git merge-base HEAD <base>)"..HEAD
git status --porcelain=v1 --untracked-files=all
```

Decode `git status` paths, including the destination of a rename. Require each new or updated record to match at least one selected path to a `Scope` glob. When none matches, report the missing coverage and resolve the intended scope with the user; keep record-only maintenance tied to the implementation rather than adding the record's own path to make it pass. Report which evidence set was used and its matched paths.

## 6. Draft approval gate

When the user has already authorized the concrete repair or record update, apply it within that scope. Otherwise present the complete resulting records and related-record dispositions, including each supersession path and reason, and obtain approval before writing. A new semantic choice outside the authorized scope requires a decision; mechanical edits do not reset prior authorization.

## 7. Report

When root `AGENTS.md` has no resolving decision pointer for the selected `<dir>`, suggest `/setup-project-docs` to register it. Account for every search hit, changed record, relationship, anchor verification, scope match, and unresolved question. A `proposed` record awaiting landing needs a Land update after merge. Name any discovered implementation and its changed paths; mark a record-only anchor as a confirmed exception. Include every `Superseded-by` path and reason.

```text
Record: docs/decisions/2026-10-27-use-postgres.md
Status: accepted
Related: 2026-03-02-mysql-setup.md -> overlapping, cross-linked
Anchor: PR #412 -> MERGED (gh pr view 412 --json state,files)
Scope: src/db/** matched src/db/client.ts
Open: none
```
