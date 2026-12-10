#!/usr/bin/env bash
# Print the issue number(s) a pull request closes ("Closes #N"), one per line.
# Uses GitHub's closing references, with a body regex as fallback.
#
# Usage: scripts/pr-issue.sh <pr-number>
# Env (optional): GITHUB_REPOSITORY (owner/name)
set -euo pipefail

[ $# -eq 1 ] || { echo "usage: $0 <pr-number>" >&2; exit 2; }
PR="$1"
REPO="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"

data=$(gh api graphql -f query='
  query($owner: String!, $name: String!, $n: Int!) {
    repository(owner: $owner, name: $name) {
      pullRequest(number: $n) { body closingIssuesReferences(first: 10) { nodes { number } } }
    }
  }' -f owner="${REPO%%/*}" -f name="${REPO##*/}" -F n="$PR" \
  --jq '.data.repository.pullRequest | [((.closingIssuesReferences.nodes // []) | map(.number) | join(" ")), (.body // "")] | @tsv')

issues=$(printf '%s' "$data" | cut -f1)
if [ -z "$issues" ]; then
  body=$(printf '%s' "$data" | cut -f2-)
  issues=$(printf '%b' "$body" | grep -oiE '(close[sd]?|fix(e[sd])?|resolve[sd]?) #[0-9]+' | grep -oE '[0-9]+' | sort -un || true)
fi
for i in $issues; do echo "$i"; done
