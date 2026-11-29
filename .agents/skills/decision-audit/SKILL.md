---
name: decision-audit
description: Read-only audit of decision records for a PR, local changes, or the whole repository. Report routing, status, scope, anchor, supersession, and overdue-review findings with command evidence.
disable-model-invocation: true
---

# Audit decision records

Produce a read-only report of records needing human attention, without judging whether code still honors a decision. Cite each finding with its command and observed output; leave every edit to `decision-write`.

## 1. Resolve the inputs

Accept `mode` (`pr`, `local`, or `full`; default `pr`), optional `base` for the change set, and optional `scope` paths replacing the computed change set.

Resolve `<default-branch>` using the default-branch procedure in [Verify the anchor](../decision-write/references/land.md#verify-the-anchor); `<base>` in that reference means `<default-branch>` here. Use it for commit-anchor checks, patch-identity recovery, and review history. If it cannot be resolved, mark those checks `Unverified` and continue the independent checks.

Resolve `<change-base>` only for `pr` or `local` when `scope` is absent. Use the supplied `base`; otherwise use the PR base for `pr` or `<default-branch>` for `local`. If the local default branch is unresolved, the newest tag or `HEAD~20` may supply the change comparison only. An unresolved `<change-base>` leaves that change set unverified; it does not block anchor checks against a resolved default branch. Report both selected refs and any failed resolution attempts.

Resolve `<dir>` in this order:

1. Use a caller-supplied record or directory path.
2. Otherwise, resolve the decision pointer in root `AGENTS.md` under `## Project docs` when it points to an existing `<dir>/AGENTS.md`.
3. Otherwise, inspect `docs/decisions/`, `docs/adr/`, and `doc/adr/`.

Report the selected path. If several candidates remain, ask which is current and wait. If none exists or it contains no records, report that normal result and stop.

## 2. Collect the evidence

When `scope` is absent, compute the change set:

```bash
# pr
git diff --name-only "$(git merge-base HEAD <change-base>)"..HEAD

# local: base-relative commits plus the working tree and index
git diff --name-only "$(git merge-base HEAD <change-base>)"..HEAD
git status --porcelain=v1 --untracked-files=all
```

Decode `git status` paths, including the destination of a rename. For `full`, use all tracked files. Exclude lock files, generated files, snapshots, and pure assets from the computed set; record these exclusions and the final set. An explicit `scope` replaces the computed set but does not change anchor checks against `<default-branch>`.

Read `<dir>/AGENTS.md` and `<dir>/README.md` when present; these are conventions, not records. Apply their conventions to every other `*.md`. Parse each header through its first `## ` heading. List records missing any of `Status`, `Date`, `Scope`, `Implemented-by`, or `Review` separately as `Legacy`; they receive no further checks until the required fields are restored. `Superseded-by` is optional for current records; check it only under E.

Apply every applicable check to every current record; a record may have multiple findings. Use [Match Scope paths](../decision-write/references/scope.md) for every glob/path check and retain the matches as evidence.

## 3. Run the checks

Apply A, B, B′, and D only to non-`superseded` records; apply C and E as specified below.

**A — Route.** For each record whose `Scope` matches the change set, report its title, path, matched paths, and change-set evidence in one line.

**B — Status pair.** Use the anchor results below and report each matching row:

| Status | Anchor result | Finding |
|---|---|---|
| `proposed` | verified | Should be `accepted` |
| `accepted` | pending | Landing lacks verified evidence |

For `proposed`, a pending anchor is normal; report the record as pending. When a matching change is known to have merged but the anchor is `-`, inspect that change and report a candidate Land update with its implementation paths. Do not accept a record from status metadata alone. An `accepted` record with a pending anchor is a status-pair finding. An unverified anchor belongs in `Unverified`, outside B and C.

**B′ — Dead scope.** For each `accepted` record with no `Scope` glob matching an existing file, report its path and glob-check evidence. Ask whether the decision is obsolete or its scope is wrong.

**C — Broken anchor.** For each non-`superseded` `Implemented-by` value, classify it with evidence:

| Value | Verification | Result |
|---|---|---|
| `-` or missing | None | Pending |
| `PR #N` | `gh pr view N --json state,files` | `MERGED`: continue below; `OPEN`: pending; `CLOSED`: C; otherwise: unverified |
| `commit:SHA` | `git merge-base --is-ancestor SHA <default-branch>` | Exit 0: continue below; exit 1: C; otherwise: unverified |
| Any value | Command unavailable, authentication fails, or object cannot be read | Unverified |

For a landed PR or ancestral commit, list its paths with `gh pr view N --json files --jq '.files[].path'` or `git show --pretty=format: --name-only SHA`. Apply [historical implementation paths](../decision-write/references/scope.md#historical-implementation-paths): `Verified` requires a direct or evidenced mapped scope match and a path outside the decision directory at the implementation revision. Include any rename evidence. Unavailable or unresolved evidence is unverified; a completed check that fails either requirement is C.

Before reporting a commit as lost, read [Recover a rewritten commit](references/recover-commit.md) and attempt patch-identity recovery while its object remains available.

**D — Overdue review.** In `full` mode only, use the repository's review-date convention. A last-reviewed date is context, not a deadline; report overdue reviews only when the convention supplies a due date or review interval. An undefined convention leaves this check unverified. For each overdue record, collect matching changes since the decision date:

```bash
date +%F
git log --since=<Date> --format=%H <default-branch> --
```

List each commit's paths and filter them with the shared matcher before counting it; the record's `Scope` value is matcher input, not a Git pathspec. Include the matched-commit count and latest subject when present. A missed deadline is a finding even when there are no matching changes; suggest human review and update the date according to the convention.

**E — Superseded record.** For each current `superseded` record, report when `Superseded-by` is missing, does not resolve to a record in `<dir>`, or carries no ` — <reason>` text. Suggest adding the replacing record path and a one-line reason.

## 4. Report and trim

Account for every current record as pending, clean, unverified, or carrying one or more findings. The check letters are A route, B status, B′ dead scope, C broken anchor, D overdue review, and E superseded; name them for the reader instead of showing a bare letter. Order findings `C`, `B`, `B′`, `E`, `D`, `A`; within each class, put more matched files first.

Trim by mode:
- `pr`: at most 15 findings, followed by the omitted count.
- `local`: at most 8 findings, including at most 3 class-A findings.
- `full`: no trimming; report every class count, including zeroes.

Report with tables, summary first.

**Disposition.** One row per outcome, listing the records in it:

| Outcome | Count | Records |
|---|---|---|
| Pending | <n> | <paths or `-`> |
| Clean | <n> | <paths or `-`> |
| Unverified | <n> | <paths or `-`> |
| Findings | <n> | <paths or `-`> |

In `full` mode, follow it with a count for each class under its readable name, even when zero.

**Findings.** One row per finding. Name the class in words:

| Class | Record | Problem | Evidence | Suggest |
|---|---|---|---|---|
| Broken anchor (C) | docs/decisions/2026-08-14-use-postgres.md | `commit:3f9a1c2` is not in history | `git merge-base --is-ancestor 3f9a1c2 origin/main` exits 1 | Replace the anchor with `commit:8ff9f762` (patch-id d064e03f4e53) |

Include `Evidence` for every finding.

**Legacy and unverified.** Keep these out of the findings table, one row per item:

| Type | Record | Reason | Evidence |
|---|---|---|---|
| Legacy | docs/decisions/2026-08-01-x.md | Missing `Review` field | Header parse |
| Unverified | docs/decisions/2026-08-14-use-postgres.md | `gh` not authenticated | `gh pr view 42` fails |

Say when no current record carries a finding. An unavailable or unauthenticated `gh` leaves PR anchors unverified while the other checks continue. Route all edits to `decision-write`; suggest `/setup-project-docs` only when the decision directory or its root pointer is missing.
