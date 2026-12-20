#!/bin/bash
# Approves the staged versions of every public @ggraphic package, then moves `latest` along.
# The release workflow publishes over trusted publishing, which only stages a version: it stays
# invisible on npm until a maintainer approves it with 2FA. Run this by hand after a release, in
# your own terminal, logged in to npm (`npm login`). npm asks for the one-time password per
# version. Needs npm >= 11.15 for `npm stage`; npx fetches it when the local npm is older.
#
#   scripts/approve-staged.sh            approve all staged @ggraphic versions
#   scripts/approve-staged.sh --dry-run  only list them
set -euo pipefail
cd "$(dirname "$0")/.."

dry_run=false
[ "${1:-}" = "--dry-run" ] && dry_run=true

npm11() { npx -y npm@11 "$@"; }

npm11 whoami >/dev/null 2>&1 || { echo "Not logged in to npm: run 'npm login' first." >&2; exit 1; }

pkgs=$(pnpm -r ls --depth -1 --json | jq -r '.[] | select(.private | not) | select(.name | startswith("@ggraphic/")) | .name')
approved=0
for pkg in $pkgs; do
  json=$(npm11 stage list "$pkg" --json 2>/dev/null || echo '[]')
  # One line per staged version: <stage-id> <version>. The id field is read under either name.
  staged=$(echo "$json" | jq -r '[.. | objects | select(has("id") or has("stageId"))]
    | unique_by(.id // .stageId) | .[] | "\(.id // .stageId) \(.version // "?")"')
  if [ -z "$staged" ]; then echo "none $pkg"; continue; fi
  while read -r id version; do
    echo "stage $pkg@$version ($id)"
    if [ "$dry_run" = false ]; then
      npm11 stage approve "$id" </dev/tty
      approved=$((approved + 1))
    fi
  done <<< "$staged"
done

if [ "$approved" -gt 0 ]; then
  echo "Approved $approved version(s). Moving latest:"
  scripts/move-latest.sh
fi
