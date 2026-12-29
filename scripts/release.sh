#!/usr/bin/env bash
# Release: resolve the single committed docs/releases/<version> draft, verify the
# requested bumpp release target matches it, then run bumpp. The archive files stay
# in the repository and in the release commit; no cleanup commit follows the tag.
set -euo pipefail
cd "$(dirname "$0")/.."

for arg in "$@"; do
  case "$arg" in
    -h|--help|-v|--version) exec bumpp "$@" ;;
  esac
done

TARGET="$(node scripts/release-notes.ts --pending-version)"

args=()
dry_run=0
for arg in "$@"; do
  if [ "$arg" = "--dry-run" ]; then
    dry_run=1
  elif [ "$arg" != "--" ]; then
    args+=("$arg")
  fi
done

requested=""
if [ "${#args[@]}" -gt 0 ] && [[ "${args[0]}" != -* ]]; then
  requested="${args[0]}"
fi
i=0
while [ "$i" -lt "${#args[@]}" ]; do
  case "${args[$i]}" in
    --release=*) requested="${args[$i]#--release=}" ;;
    --release)
      i=$((i + 1))
      if [ "$i" -lt "${#args[@]}" ]; then requested="${args[$i]}"; fi
      ;;
  esac
  i=$((i + 1))
done

if [ -n "$requested" ]; then
  normalized="${requested#v}"
  if [ "$normalized" != "$TARGET" ]; then
    echo "error: Release target is fixed to $TARGET by docs/releases/$TARGET.md; run: vp run release $TARGET" >&2
    exit 1
  fi
else
  args+=("$TARGET")
fi

if [ "$dry_run" -eq 1 ]; then
  exec node scripts/release-notes.ts --dry-run "${args[@]}"
fi

exec bumpp "${args[@]}"
