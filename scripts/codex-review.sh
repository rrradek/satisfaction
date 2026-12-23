#!/usr/bin/env bash
# Print Codex's review comment for one commit of a pull request, waiting for it if asked to.
# Exits 1 without output when there is none in time.
#
# Usage: scripts/codex-review.sh <pr-number> <head-sha> [wait-minutes, default 0]
# Env (optional): GITHUB_REPOSITORY (owner/name)
#
# The review comes from a ChatGPT task that comments through the owner's account. Anyone can
# comment on a public repo, so a comment counts only if it was posted by the ChatGPT app AND by the
# repo owner, names exactly this commit and ends with a verdict line.
set -euo pipefail

[ $# -ge 2 ] || { echo "usage: $0 <pr-number> <head-sha> [wait-minutes]" >&2; exit 2; }
PR="$1"; SHA="$2"; MINUTES="${3:-0}"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "codex-review: not a full commit SHA: $SHA" >&2; exit 2; }
REPO="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"

deadline=$((SECONDS + MINUTES * 60))
while true; do
  # A failed API call counts as "not there yet". One JSON string per line, newest last.
  found=$(gh api "repos/$REPO/issues/$PR/comments?per_page=100" --paginate --jq '.[]
    | select(.performed_via_github_app.slug == "chatgpt-codex-connector" and .author_association == "OWNER")
    | .body | select(startswith("## Codex review") and contains("Reviewed head: `'"$SHA"'`")
        and test("VERDICT: (CLEAN|BLOCKERS)\\s*$"))
    | @json' | tail -n 1) || found=""
  if [ -n "$found" ]; then printf '%s' "$found" | jq -r .; exit 0; fi
  [ "$SECONDS" -lt "$deadline" ] || exit 1
  sleep 20
done
