#!/usr/bin/env bash
# Move an issue's card on the GitHub Project board to a given Status column.
#
# Usage: scripts/project-status.sh <issue-or-pr-number> "<Status name>"
#   e.g. scripts/project-status.sh 12 "Code review"
#
# - If the number is a pull request, the linked issue(s) are resolved through
#   "Closes #N" (GitHub's closing references, with a body regex as fallback).
# - The project is the one linked to the repository (set PROJECT_TITLE if more
#   than one project is linked). Field and option IDs are resolved by name.
# - If the issue is not on the board yet, it is added first.
#
# Auth: uses the gh CLI. In GitHub Actions set GH_TOKEN to PROJECT_TOKEN
# (a classic PAT with repo + project scopes); GITHUB_TOKEN cannot edit
# user-owned projects.
#
# Env (optional): GITHUB_REPOSITORY (owner/name, default: current repo),
#                 PROJECT_TITLE, STATUS_FIELD (default "Status").
set -euo pipefail

die() { echo "project-status: $*" >&2; exit 1; }

[ $# -eq 2 ] || die "usage: $0 <issue-or-pr-number> <status-name>"
NUMBER="$1"
STATUS="$2"
case "$NUMBER" in ''|*[!0-9]*) die "not a number: $NUMBER" ;; esac

REPO="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
OWNER="${REPO%%/*}"
NAME="${REPO##*/}"
FIELD_NAME="${STATUS_FIELD:-Status}"

# --- 1. Project linked to the repo -------------------------------------------
projects=$(gh api graphql -f query='
  query($owner: String!, $name: String!) {
    repository(owner: $owner, name: $name) {
      projectsV2(first: 20) { nodes { id title closed } }
    }
  }' -f owner="$OWNER" -f name="$NAME" \
  --jq '.data.repository.projectsV2.nodes[] | select(.closed == false) | "\(.id)\t\(.title)"')

if [ -n "${PROJECT_TITLE:-}" ]; then
  PROJECT_ID=$(printf '%s\n' "$projects" | awk -F'\t' -v t="$PROJECT_TITLE" '$2 == t { print $1; exit }')
else
  count=$(printf '%s\n' "$projects" | grep -c . || true)
  [ "$count" -eq 1 ] || die "expected 1 open project linked to $REPO, found $count; set PROJECT_TITLE"
  PROJECT_ID=$(printf '%s\n' "$projects" | cut -f1)
fi
[ -n "${PROJECT_ID:-}" ] || die "project not found (PROJECT_TITLE='${PROJECT_TITLE:-}')"

# --- 2. Status field and option IDs by name ----------------------------------
FIELD_ID=$(gh api graphql -f query='
  query($id: ID!) { node(id: $id) { ... on ProjectV2 {
    fields(first: 50) { nodes { ... on ProjectV2SingleSelectField { id name } } } } } }' \
  -f id="$PROJECT_ID" --jq ".data.node.fields.nodes[] | select(.name == \"$FIELD_NAME\") | .id")
[ -n "$FIELD_ID" ] || die "field '$FIELD_NAME' not found"

OPTION_ID=$(gh api graphql -f query='
  query($id: ID!) { node(id: $id) { ... on ProjectV2SingleSelectField { options { id name } } } }' \
  -f id="$FIELD_ID" --jq ".data.node.options[] | select(.name == \"$STATUS\") | .id")
[ -n "$OPTION_ID" ] || die "status option '$STATUS' not found in field '$FIELD_NAME'"

# --- 3. Issue numbers (resolve PR -> linked issues) ---------------------------
kind_and_data=$(gh api graphql -f query='
  query($owner: String!, $name: String!, $n: Int!) {
    repository(owner: $owner, name: $name) {
      issueOrPullRequest(number: $n) {
        __typename
        ... on PullRequest {
          body
          closingIssuesReferences(first: 10) { nodes { number } }
        }
      }
    }
  }' -f owner="$OWNER" -f name="$NAME" -F n="$NUMBER" \
  --jq '.data.repository.issueOrPullRequest | [.__typename, ((.closingIssuesReferences.nodes // []) | map(.number) | join(" ")), (.body // "")] | @tsv')
[ -n "$kind_and_data" ] || die "#$NUMBER not found in $REPO"

KIND=$(printf '%s' "$kind_and_data" | cut -f1)
if [ "$KIND" = "PullRequest" ]; then
  ISSUES=$(printf '%s' "$kind_and_data" | cut -f2)
  if [ -z "$ISSUES" ]; then
    body=$(printf '%s' "$kind_and_data" | cut -f3-)
    ISSUES=$(printf '%b' "$body" | grep -oiE '(close[sd]?|fix(e[sd])?|resolve[sd]?) #[0-9]+' | grep -oE '[0-9]+' | sort -u | tr '\n' ' ' || true)
  fi
  [ -n "${ISSUES// /}" ] || die "PR #$NUMBER has no linked issue (missing 'Closes #N')"
else
  ISSUES="$NUMBER"
fi

# --- 4. Find or add the board item, then set Status --------------------------
for issue in $ISSUES; do
  data=$(gh api graphql -f query='
    query($owner: String!, $name: String!, $n: Int!) {
      repository(owner: $owner, name: $name) {
        issue(number: $n) { id projectItems(first: 20) { nodes { id project { id } } } }
      }
    }' -f owner="$OWNER" -f name="$NAME" -F n="$issue" \
    --jq ".data.repository.issue | [.id, ((.projectItems.nodes[] | select(.project.id == \"$PROJECT_ID\") | .id) // \"\")] | @tsv")
  ISSUE_ID=$(printf '%s' "$data" | cut -f1)
  ITEM_ID=$(printf '%s' "$data" | cut -f2)
  [ -n "$ISSUE_ID" ] || die "issue #$issue not found"

  if [ -z "$ITEM_ID" ]; then
    ITEM_ID=$(gh api graphql -f query='
      mutation($p: ID!, $c: ID!) { addProjectV2ItemById(input: {projectId: $p, contentId: $c}) { item { id } } }' \
      -f p="$PROJECT_ID" -f c="$ISSUE_ID" --jq '.data.addProjectV2ItemById.item.id')
  fi

  gh api graphql -f query='
    mutation($p: ID!, $i: ID!, $f: ID!, $o: String!) {
      updateProjectV2ItemFieldValue(input: {projectId: $p, itemId: $i, fieldId: $f,
        value: {singleSelectOptionId: $o}}) { projectV2Item { id } }
    }' -f p="$PROJECT_ID" -f i="$ITEM_ID" -f f="$FIELD_ID" -f o="$OPTION_ID" >/dev/null
  echo "project-status: #$issue -> $STATUS"
done
