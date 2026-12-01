# Recover a rewritten commit

When an `Implemented-by: commit:SHA` is outside `<default-branch>` but its object remains available, recover its patch identity before reporting it as lost:

```bash
git show --diff-merges=first-parent <dead-sha> | git patch-id --stable
```

Search plausible replacements within the record's date and scope:

```bash
git log --since=<Date> --format=%H <default-branch> -- |
  while read -r sha; do git show --diff-merges=first-parent "$sha" | git patch-id --stable | awk -v sha="$sha" '{print $1, sha}'; done |
  grep -F "<patch-id>"
```

Collect [implementation paths](../../decision-write/references/land.md#implementation-paths) and filter each candidate with the shared `Scope` matcher before comparing its patch identity. Both sides use the first-parent diff for merges. Require a nonempty patch ID; an empty result is not a match. A match supports suggesting the replacement SHA; otherwise leave replacement to a human. Prefer PR anchors in squash-merged repositories.
