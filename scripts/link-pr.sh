#!/usr/bin/env bash
# Make an agent's pull request easy to find from its issue.
#
#   scripts/link-pr.sh <issue> <pr-url> [model]
#
# 1. Puts a "Pull request: <url>" line at the very top of the issue description,
#    between <!-- agent-pr --> markers (replaced on a later run, never duplicated).
#    GitHub renders the URL as the PR title with its open/merged icon.
# 2. Posts a timeline comment saying the PR was opened.
#
# Env: GH_TOKEN with issues:write, GITHUB_REPOSITORY (or run inside the repo).
set -euo pipefail

ISSUE="${1:?usage: link-pr.sh <issue> <pr-url> [model]}"
PR_URL="${2:?usage: link-pr.sh <issue> <pr-url> [model]}"
MODEL="${3:-}"
REPO="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

body=$(gh issue view "$ISSUE" --repo "$REPO" --json body --jq .body)
{
  printf '<!-- agent-pr -->\n**Pull request:** %s\n<!-- /agent-pr -->\n\n' "$PR_URL"
  # Drop an earlier block (markers included) and the blank line after it.
  printf '%s\n' "$body" | tr -d '\r' | awk '
    /^<!-- agent-pr -->$/   { skip = 1; next }
    /^<!-- \/agent-pr -->$/ { skip = 0; drop_blank = 1; next }
    skip { next }
    drop_blank && /^$/ { drop_blank = 0; next }
    { drop_blank = 0; print }'
} > "$TMP"
gh issue edit "$ISSUE" --repo "$REPO" --body-file "$TMP" >/dev/null

gh issue comment "$ISSUE" --repo "$REPO" --body "🔀 **Pull request opened:** $PR_URL

The builder agent${MODEL:+ (\`$MODEL\`)} finished this task. The reviewer agent checks the PR now; the card is in **Code review**." >/dev/null
echo "link-pr: #$ISSUE -> $PR_URL"
