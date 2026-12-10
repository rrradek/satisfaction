#!/usr/bin/env bash
# Dispatcher: decide which board cards an agent should start on.
#
# - Counts active work: open issues in "Agent working" / "Code review", or labeled agent:build.
# - Retries issues labeled agent:failed (max MAX_RETRIES, with a cool-down), as free slots allow.
# - Starts issues in "Todo" whose "Depends on #N" issues are all closed, up to MAX_PARALLEL.
# Starting = adding the agent:build label, which triggers claude-build.yml.
#
# Must run with a token that can read the project and whose label events trigger
# workflows: in Actions set GH_TOKEN to PROJECT_TOKEN (GITHUB_TOKEN events do not trigger).
#
# Env: MAX_PARALLEL (default 2), MAX_RETRIES (default 2), RETRY_COOLDOWN_MIN (default 30),
#      DRY_RUN=1 to only print decisions, GITHUB_REPOSITORY, PROJECT_TITLE (optional).
set -euo pipefail

MAX_PARALLEL="${MAX_PARALLEL:-2}"
MAX_RETRIES="${MAX_RETRIES:-2}"
RETRY_COOLDOWN_MIN="${RETRY_COOLDOWN_MIN:-30}"
DRY_RUN="${DRY_RUN:-0}"
REPO="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
OWNER="${REPO%%/*}"
NAME="${REPO##*/}"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"

log() { echo "$*"; echo "- $*" >> "$SUMMARY"; }
act() {  # run a mutating command unless DRY_RUN
  if [ "$DRY_RUN" = "1" ]; then echo "  [dry-run] $*" >&2; else "$@"; fi
}

# --- Project linked to the repo ----------------------------------------------
projects=$(gh api graphql -f query='
  query($owner: String!, $name: String!) {
    repository(owner: $owner, name: $name) { projectsV2(first: 20) { nodes { id title closed } } }
  }' -f owner="$OWNER" -f name="$NAME" \
  --jq '.data.repository.projectsV2.nodes[] | select(.closed == false) | "\(.id)\t\(.title)"')
if [ -n "${PROJECT_TITLE:-}" ]; then
  PROJECT_ID=$(printf '%s\n' "$projects" | awk -F'\t' -v t="$PROJECT_TITLE" '$2 == t { print $1; exit }')
else
  [ "$(printf '%s\n' "$projects" | grep -c .)" -eq 1 ] || { echo "expected exactly 1 project linked to $REPO" >&2; exit 1; }
  PROJECT_ID=$(printf '%s\n' "$projects" | cut -f1)
fi

# --- All board items: number <TAB> state <TAB> status <TAB> ,labels, <TAB> status-changed-at
items=""
cursor=""
while :; do
  page=$(gh api graphql -f query='
    query($id: ID!, $after: String) {
      node(id: $id) { ... on ProjectV2 {
        items(first: 100, after: $after) {
          pageInfo { hasNextPage endCursor }
          nodes {
            status: fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name updatedAt } }
            content { ... on Issue { number state repository { nameWithOwner } labels(first: 30) { nodes { name } } } }
          }
        }
      } }
    }' -f id="$PROJECT_ID" ${cursor:+-f after="$cursor"} \
    --jq ".data.node.items | (.nodes[] | select(.content.number != null and .content.repository.nameWithOwner == \"$REPO\")
          | \"\(.content.number)\t\(.content.state)\t\(.status.name // \"\")\t,\([.content.labels.nodes[].name] | join(\",\")),\t\(.status.updatedAt // \"\")\"),
          \"__CURSOR__\t\(.pageInfo.hasNextPage)\t\(.pageInfo.endCursor // \"\")\"")
  items="$items$(printf '%s\n' "$page" | grep -v '^__CURSOR__')"$'\n'
  meta=$(printf '%s\n' "$page" | grep '^__CURSOR__')
  [ "$(printf '%s' "$meta" | cut -f2)" = "true" ] || break
  cursor=$(printf '%s' "$meta" | cut -f3)
done
items=$(printf '%s' "$items" | grep . | sort -n -k1,1 || true)

has_label() { case "$1" in *",$2,"*) return 0 ;; *) return 1 ;; esac; }

# --- Active work ---------------------------------------------------------------
active=0
while IFS=$'\t' read -r num state status labels status_at; do
  [ -n "$num" ] && [ "$state" = "OPEN" ] || continue
  if [ "$status" = "Agent working" ] || [ "$status" = "Code review" ] || has_label "$labels" "agent:build"; then
    active=$((active + 1))
  fi
done <<< "$items"
slots=$((MAX_PARALLEL - active))
log "Active: $active / MAX_PARALLEL $MAX_PARALLEL → free slots: $slots"

# Comments of an issue as "marker<TAB>minutes-ago" lines, oldest first.
markers() {
  gh issue view "$1" --repo "$REPO" --json comments --jq '.comments[]
    | select(.body | test("<!-- agent-(retry|failed|reset) -->"))
    | "\(.body | capture("<!-- agent-(?<m>retry|failed|reset) -->").m)\t\(((now - (.createdAt | fromdateiso8601)) / 60) | floor)"'
}

open_pr_for() {
  gh api graphql -f query='
    query($owner: String!, $name: String!, $n: Int!) {
      repository(owner: $owner, name: $name) { issue(number: $n) {
        closedByPullRequestsReferences(first: 5, includeClosedPrs: false) { nodes { number state } } } }
    }' -f owner="$OWNER" -f name="$NAME" -F n="$1" \
    --jq '[.data.repository.issue.closedByPullRequestsReferences.nodes[] | select(.state == "OPEN") | .number] | first // empty'
}

deps_closed() {  # prints unmet deps; returns 1 if any
  local body deps unmet="" d st
  body=$(gh issue view "$1" --repo "$REPO" --json body --jq .body)
  deps=$(printf '%s\n' "$body" | grep -iE 'depends on' | grep -oE '#[0-9]+' | tr -d '#' | sort -un || true)
  for d in $deps; do
    st=$(gh issue view "$d" --repo "$REPO" --json state --jq .state 2>/dev/null || echo MISSING)
    [ "$st" = "CLOSED" ] || unmet="$unmet #$d($st)"
  done
  [ -z "$unmet" ] || { echo "$unmet"; return 1; }
}

# True if the card's Status was set after the issue last got agent:failed / needs-human,
# i.e. a person moved it (back) to Todo. A card that stayed in Todo because a workflow
# could not move it is NOT a fresh order; treating it as one would loop forever.
moved_after_failure() {  # $1 issue, $2 status updatedAt (ISO 8601, UTC)
  local failed_at
  failed_at=$(gh api graphql -f query='
    query($owner: String!, $name: String!, $n: Int!) {
      repository(owner: $owner, name: $name) { issue(number: $n) {
        timelineItems(itemTypes: [LABELED_EVENT], last: 50) { nodes { ... on LabeledEvent { createdAt label { name } } } } } }
    }' -f owner="$OWNER" -f name="$NAME" -F n="$1" \
    --jq '[.data.repository.issue.timelineItems.nodes[] | select(.label.name == "agent:failed" or .label.name == "needs-human") | .createdAt] | max // ""')
  [ -n "$2" ] && [[ "$2" > "$failed_at" ]]
}

start_build() {  # $1 issue
  act gh issue edit "$1" --repo "$REPO" --add-label "agent:build" >/dev/null
}

# --- 1. Retries of failed runs -----------------------------------------------
while IFS=$'\t' read -r num state status labels status_at; do
  [ -n "$num" ] && [ "$state" = "OPEN" ] || continue
  has_label "$labels" "agent:failed" || continue
  has_label "$labels" "human" && continue
  has_label "$labels" "needs-human" && continue
  # A person moved it back to Todo after the failure: handled below as a fresh order.
  [ "$status" = "Todo" ] && moved_after_failure "$num" "$status_at" && continue

  m=$(markers "$num")
  # Count retries since the last manual reset.
  retries=$(printf '%s\n' "$m" | awk -F'\t' '$1=="reset"{n=0} $1=="retry"{n++} END{print n+0}')
  last_fail=$(printf '%s\n' "$m" | awk -F'\t' '$1=="failed"{v=$2} END{print v}')

  if [ "$retries" -ge "$MAX_RETRIES" ]; then
    log "#$num: failed after $retries retries → needs-human"
    act gh issue edit "$num" --repo "$REPO" --add-label "needs-human" >/dev/null
    act gh issue comment "$num" --repo "$REPO" --body "<!-- agent-gave-up -->
🛑 The agent failed again after $retries retries. Your decision is needed. To start over, move the card back to **Todo**." >/dev/null
    continue
  fi
  if [ -n "$last_fail" ] && [ "$last_fail" -lt "$RETRY_COOLDOWN_MIN" ]; then
    log "#$num: failed ${last_fail} min ago, waiting for ${RETRY_COOLDOWN_MIN} min cool-down"
    continue
  fi
  if [ "$slots" -le 0 ]; then
    log "#$num: retry pending, no free slot"
    continue
  fi
  log "#$num: retry $((retries + 1))/$MAX_RETRIES"
  act gh issue edit "$num" --repo "$REPO" --remove-label "agent:failed" >/dev/null
  act gh issue comment "$num" --repo "$REPO" --body "<!-- agent-retry -->
🔁 Retrying the agent (attempt $((retries + 1))/$MAX_RETRIES)." >/dev/null
  start_build "$num"
  slots=$((slots - 1))
done <<< "$items"

# --- 2. New work from Todo -----------------------------------------------------
while IFS=$'\t' read -r num state status labels status_at; do
  [ -n "$num" ] && [ "$state" = "OPEN" ] && [ "$status" = "Todo" ] || continue
  has_label "$labels" "agent:build" && continue
  if has_label "$labels" "human"; then
    log "#$num: labeled human, agents skip it (move it out of Todo)"
    continue
  fi
  if [ "$slots" -le 0 ]; then
    log "#$num: waiting for a free slot"
    continue
  fi
  if ! unmet=$(deps_closed "$num"); then
    log "#$num: waiting for dependencies:$unmet"
    continue
  fi
  pr=$(open_pr_for "$num")
  if [ -n "$pr" ]; then
    log "#$num: already has open PR #$pr, not starting a second build"
    continue
  fi
  # Moving a card to Todo is a fresh order: clear earlier failure state.
  if has_label "$labels" "agent:failed" || has_label "$labels" "needs-human"; then
    if ! moved_after_failure "$num" "$status_at"; then
      log "#$num: in Todo but not moved since it failed; not a fresh order (move it out of Todo and back to restart)"
      continue
    fi
    for l in agent:failed needs-human; do
      has_label "$labels" "$l" && act gh issue edit "$num" --repo "$REPO" --remove-label "$l" >/dev/null
    done
    act gh issue comment "$num" --repo "$REPO" --body "<!-- agent-reset -->
▶️ Card moved back to Todo: starting over." >/dev/null
  fi
  log "#$num: starting build"
  start_build "$num"
  slots=$((slots - 1))
done <<< "$items"

log "Done. Slots left: $slots"
