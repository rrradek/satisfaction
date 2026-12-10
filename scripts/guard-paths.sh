#!/usr/bin/env bash
# Fail if the current branch changes files that agents must never touch.
# Prints the offending paths (one per line) and exits 1; exits 0 when clean.
#
# Usage: scripts/guard-paths.sh <base-ref>     e.g. origin/main
set -euo pipefail

[ $# -eq 1 ] || { echo "usage: $0 <base-ref>" >&2; exit 2; }
BASE="$1"

# Keep in sync with CLAUDE.md "Forbidden".
FORBIDDEN='^(docs/specs/|tasks/|\.github/|scripts/|CLAUDE\.md$|\.claude/)'

changed=$(git diff --name-only "$(git merge-base "$BASE" HEAD)" HEAD)
bad=$(printf '%s\n' "$changed" | grep -E "$FORBIDDEN" || true)

if [ -n "$bad" ]; then
  printf '%s\n' "$bad"
  exit 1
fi
