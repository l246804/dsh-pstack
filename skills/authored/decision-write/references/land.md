# Find and verify the implementation

Use this reference for Land anchor discovery, record-only fallback, and anchor verification under the default convention. Apply the project's convention selected in the main skill when it differs.

## Find the implementation

In Land when no candidate anchor is available, [resolve the default branch](#resolve-the-default-branch) as `<base>`, then search commits and merged PRs touching the record's `Scope`:

```bash
git log --since=<Date> --format='%H %cs %s' <base> --
git log --until=<Date> --format='%H %cs %s' <base> --
gh pr list --state merged --search "<record title or scope keyword>" --json number,title,mergedAt,files --limit 20
```

If `Scope` is absent, search commit subjects and PR titles for the record's title or keywords. Start at its `Date`; for a retrospective record, also inspect recent commits before `Date` that touch `Scope` with the `--until` form. If `gh` is unavailable, search commits and report that PR discovery was skipped.

Keep candidates whose changed paths intersect `Scope` and include at least one path outside the decision directory at that revision. Apply [historical implementation paths](scope.md#historical-implementation-paths) when the module has moved; a change containing only decision records is not an implementation. Use one clearly matching candidate's `PR #N` or `commit:SHA`. If several match, list their dates, titles, and paths and ask which one. If none matches, use the fallback below.

## Record-only fallback

When no implementation exists and the user still wants `accepted`, explain both points and wait for explicit confirmation:

- **Reason:** the record commit records the decision but does not implement it, so the anchor would claim a landing that never happened.
- **Consequence:** `decision-audit` reports this anchor as a C finding; a later implementation should replace it.

Ask whether to use `commit:<record-commit>` or leave `proposed` + `-`. Use `accepted` + `commit:<record-commit>` only after confirmation, and report the exception. If project conventions prohibit this anchor, the confirmation must explicitly authorize that exception; the skill itself does not override the convention. If that commit is outside the default branch, retain `proposed` + `-` until it merges.

## Resolve the default branch

Use a caller-supplied default-branch ref or the project's designated repository. Otherwise use the sole remote, or identify the target repository from the PR and Git configuration when several remotes exist. A PR's comparison base does not establish the repository's default branch.

For the selected `<remote>`, inspect its default-branch metadata:

```bash
git symbolic-ref --short refs/remotes/<remote>/HEAD
# When remote access is available, confirm the advertised branch and tip:
git ls-remote --symref <remote> HEAD
```

Resolve the selected branch to an available commit with `git rev-parse --verify '<ref>^{commit}'`. Prefer the remote-tracking ref over a same-named local branch. Compare its SHA with the advertised tip when available; an outdated or missing object leaves current landing checks unverified. When only cached metadata is available, report that limitation. In a repository without remotes, use an explicitly documented or caller-supplied default branch.

Report the repository, selected ref, and discovery evidence. The existence of `main` or `master` alone proves nothing. If the repository or default branch remains ambiguous, report it as unresolved; ask for it only when the requested write requires it. Continue independent audit checks.

## Verify the anchor

For commit anchors, resolve `<base>` using the procedure above. Verify every proposed `Implemented-by` value:

| Value | Command | Verified when |
|---|---|---|
| `PR #N` | `gh pr view N --json state,files` | `state` is `MERGED` and the change implements the decision |
| `commit:SHA` | `git merge-base --is-ancestor SHA <base>` | Exit code 0 and the change implements the decision |

Collect [implementation paths](#implementation-paths). Apply [historical implementation paths](scope.md#historical-implementation-paths) to check scope coverage and the non-record path requirement. A record-only anchor needs the confirmed exception. Return the paths and any rename evidence to the scope check.

In Draft, unlanded work or unavailable required evidence leaves a new record `proposed` + `-`; report the evidence or attempted refs. In Land, stop and report without editing. An unresolved default branch blocks commit ancestry and base-relative scope checks, but not a PR anchor verified through its repository. Use caller-supplied paths for scope coverage when available. Never demote an existing `accepted` record on failed verification; return its broken anchor to the main skill's stop-and-report rule. A Review-only update skips this reference.

## Implementation paths

Use the same path evidence for discovery, anchor verification, scope coverage, and review-history counts:

```bash
gh pr view N --json files --jq '.files[].path'
git show --format= --name-only --diff-merges=first-parent SHA
```

The Git command includes root and ordinary commits. For a merge it compares against the first parent, showing the change introduced into that history; the default combined merge diff can omit these paths. Check command success before interpreting an empty result.
