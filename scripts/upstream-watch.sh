#!/usr/bin/env bash
# Print one pipe-separated record per stale pstack or vendored skill pin.
set -euo pipefail
cd "$(dirname "$0")/.."

locked="$(jq -er '.pstackVersion' native/upstream.lock.json)"
upstream="$(curl -fsS --retry 2 --max-time 20 https://raw.githubusercontent.com/cursor/plugins/main/pstack/plugin.json | jq -er '.version')"
if [ "$locked" != "$upstream" ]; then
  printf 'pstack|%s|%s|https://github.com/cursor/plugins/tree/main/pstack\n' "$locked" "$upstream"
fi

entries="$(jq -c '.skills[] | select(type == "object") | select(.source | contains("/")) | select((.ref // "") != "")' skills/package.json)"
if [ -z "$entries" ]; then
  exit 0
fi

# A source whose upstream cannot be read is reported on stderr and counted: the scan
# finishes for every remaining source, then exits non-zero so the daily patrol never
# turns green because GitHub was down or the token expired.
skipped=0
while IFS= read -r entry; do
  source="$(jq -r '.source' <<<"$entry")"
  pin="$(jq -r '.ref' <<<"$entry")"
  IFS=/ read -r owner repo scope <<<"$source"
  if ! branch="$(gh api "repos/$owner/$repo" --jq '.default_branch')" || [ -z "$branch" ]; then
    printf 'upstream-watch: skipping %s: cannot read its default branch\n' "$source" >&2
    skipped=$((skipped + 1))
    continue
  fi
  if ! tree_json="$(gh api "repos/$owner/$repo/git/trees/$branch?recursive=1")"; then
    printf 'upstream-watch: skipping %s: cannot read its tree listing\n' "$source" >&2
    skipped=$((skipped + 1))
    continue
  fi
  if jq -e '.truncated == true' <<<"$tree_json" >/dev/null; then
    printf 'upstream-watch: skipping %s: upstream tree listing is truncated\n' "$source" >&2
    skipped=$((skipped + 1))
    continue
  fi
  tree="$(jq -r '.tree[].path' <<<"$tree_json")"

  while IFS= read -r skill; do
    dirs="$(jq -Rr --arg skill "$skill" --arg scope "$scope" '
      select($scope == "" or startswith($scope + "/")) |
      select(. == ($skill + "/SKILL.md") or endswith("/" + $skill + "/SKILL.md")) |
      rtrimstr("/SKILL.md")
    ' <<<"$tree")"
    if [ -z "$dirs" ]; then
      printf '%s|%s|not found|%s\n' "$skill" "$pin" "$source"
      continue
    fi
    while IFS= read -r dir; do
      if ! at_pin="$(gh api -X GET "repos/$owner/$repo/commits" -f "path=$dir" -f "sha=$pin" -f per_page=1 --jq '.[0].sha // empty')" ||
        ! latest="$(gh api -X GET "repos/$owner/$repo/commits" -f "path=$dir" -f per_page=1 --jq '.[0].sha // empty')"; then
        printf 'upstream-watch: skipping %s: cannot read commits for %s\n' "$source" "$dir" >&2
        skipped=$((skipped + 1))
        continue
      fi
      if [ -n "$latest" ] && [ "$at_pin" != "$latest" ]; then
        printf '%s|%s|%s|https://github.com/%s/%s/commits/%s/%s\n' \
          "$skill" "${pin:0:12}" "${latest:0:12}" "$owner" "$repo" "$branch" "$dir"
      fi
    done <<<"$dirs"
  done < <(jq -r '.skills[]' <<<"$entry")
done <<<"$entries"

if [ "$skipped" -gt 0 ]; then
  printf 'upstream-watch: %d source(s) or paths were skipped; the scan is incomplete\n' "$skipped" >&2
  exit 1
fi
