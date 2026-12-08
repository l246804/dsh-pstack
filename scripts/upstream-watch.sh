#!/usr/bin/env bash
# Print one pipe-separated record per stale pstack or vendored skill pin.
set -euo pipefail
cd "$(dirname "$0")/.."

locked="$(jq -r '.pstackVersion' native/upstream.lock.json)"
upstream="$(curl -fsS --max-time 20 https://raw.githubusercontent.com/cursor/plugins/main/pstack/plugin.json | jq -r '.version')"
if [ "$locked" != "$upstream" ]; then
  printf 'pstack|%s|%s|https://github.com/cursor/plugins/tree/main/pstack\n' "$locked" "$upstream"
fi

entries="$(jq -c '.skills[] | select(type == "object") | select(.source | contains("/")) | select((.ref // "") != "")' skills/package.json)"
if [ -z "$entries" ]; then
  exit 0
fi

while IFS= read -r entry; do
  source="$(jq -r '.source' <<<"$entry")"
  pin="$(jq -r '.ref' <<<"$entry")"
  IFS=/ read -r owner repo scope <<<"$source"
  branch="$(gh api "repos/$owner/$repo" --jq '.default_branch')"
  tree="$(gh api "repos/$owner/$repo/git/trees/$branch?recursive=1" --jq '.tree[].path')"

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
      at_pin="$(gh api "repos/$owner/$repo/commits?path=$dir&sha=$pin&per_page=1" --jq '.[0].sha // empty')"
      latest="$(gh api "repos/$owner/$repo/commits?path=$dir&per_page=1" --jq '.[0].sha // empty')"
      if [ -n "$latest" ] && [ "$at_pin" != "$latest" ]; then
        printf '%s|%s|%s|https://github.com/%s/%s/commits/%s/%s\n' \
          "$skill" "${pin:0:12}" "${latest:0:12}" "$owner" "$repo" "$branch" "$dir"
      fi
    done <<<"$dirs"
  done < <(jq -r '.skills[]' <<<"$entry")
done <<<"$entries"
