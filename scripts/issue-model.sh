#!/usr/bin/env bash
# Print the builder model alias for an issue, from its model:* label.
# model:haiku -> haiku, model:sonnet -> sonnet, model:opus -> opus; no label -> sonnet.
# If several model:* labels are present, the strongest one wins.
#
# Usage: scripts/issue-model.sh <issue-number>
set -euo pipefail

[ $# -eq 1 ] || { echo "usage: $0 <issue-number>" >&2; exit 2; }
labels=$(gh issue view "$1" ${GITHUB_REPOSITORY:+--repo "$GITHUB_REPOSITORY"} --json labels --jq '.labels[].name')

if printf '%s\n' "$labels" | grep -qx 'model:opus'; then echo opus
elif printf '%s\n' "$labels" | grep -qx 'model:sonnet'; then echo sonnet
elif printf '%s\n' "$labels" | grep -qx 'model:haiku'; then echo haiku
else echo sonnet
fi
