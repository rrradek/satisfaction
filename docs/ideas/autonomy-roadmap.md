# Roadmap: more autonomy for the agent workflow

**Status:** agreed direction, written 2026-12-22. This is the order of work, not the details:
each step links to where its details live or will live. Any conversation that works on a step
updates its row here (status, links, decisions) in the same PR as the change.

**Goal:** the product owner writes the spec and the issues and tests whole releases. Single PRs
are built, checked, reviewed and merged into the release branch without the product owner. `main` stays
under human control.

**Rule that orders the steps:** automatic merging is only as safe as the automatic checks.
Hard checks (typecheck, lint, unit tests, E2E, build, path guard) come before reviewers, and
reviewers come before auto-merge.

## Steps

| # | Step | Status | Details |
|---|---|---|---|
| 1 | One living spec, spec-first rule, release list in spec §25 | PR #91 open | CLAUDE.md "How new work starts" |
| 2 | E2E foundation (Playwright) | not started | below |
| 3 | Reviewer runs the app | not started | below |
| 4 | Second reviewer from another model (OpenAI) | being designed in another conversation | below |
| 5 | Release branch with auto-merge | proposal | [release-branch-auto-merge.md](release-branch-auto-merge.md) |
| 6 | Release pass: an agent clicks through the release | not started | below |
| 7 | First release (1.2) in the new flow, then a `docs/lessons.md` entry | not started | spec §25 |

Steps 3 and 4 can happen in either order, and 4 can happen in parallel with 2 and 3. Step 5's
auto-merge is switched on only after 2 and 3 are done (and 4, if it is on at that time).

### 2. E2E foundation

- Spec PR first: Playwright (`@playwright/test`, dev dependency) added to §19 and §21, removed
  from the Deferred list in §23.
- Then one PR (by the product owner's session, since agents cannot edit `.github/`): config,
  3–5 tests of the main paths (start a session, reminder flash with a fake clock via
  `page.clock`, an entry shows up in the calendar), a CI job on every PR.
- CLAUDE.md: every feature issue lists an E2E test in its acceptance criteria; the E2E job is a
  hard check.
- Considered and postponed: [e2e-inc/e2e](https://github.com/e2e-inc/e2e). Plain Playwright first
  (fake clock is built in, agents know it well). e2e is a candidate for step 6.

### 3. Reviewer runs the app

Today the reviewer (`claude-review.yml`, Opus) reads the issue, the spec and the diff. It never
opens the app. Proposed:

- The review job builds the PR and serves it (`npm run build && npm run preview`), and the
  reviewer gets a browser (Playwright MCP, or the e2e MCP server).
- For each acceptance criterion it can check in the UI, it does so and says what it saw.
  Screenshots go to the workflow run as artifacts and are linked from the review comment.
- It checks that the PR's E2E tests really test the acceptance criteria and were not weakened
  (the builder writes both the code and its tests).
- Only for PRs that change `src/` or `public/`; docs-only PRs keep today's review.
- Cost: a longer run and more tokens per review. Watch it on the first few PRs.

### 4. Second reviewer (OpenAI)

Designed in a separate conversation. This file only fixes how it plugs in, so steps 3 and 5 do
not need to change when it arrives:

- Its own workflow or job, and its own on/off repo variable (e.g. `OPENAI_REVIEW_ENABLED`). The
  README says the current value. Never assume it is on.
- It ends its review with the same verdict line as the Claude reviewer: `VERDICT: CLEAN` or
  `VERDICT: BLOCKERS`.
- Auto-merge (step 5) needs `CLEAN` from **every reviewer that is switched on**.
- Open for that conversation: does it also run the app (step 3) or only read the diff; how its
  blockers reach the fixer (today the fixer starts on an `@claude` comment); whether its
  blockers count as fix rounds (`MAX_ROUNDS`); the cost limit (see
  [agent-workflow-ideas.md](agent-workflow-ideas.md), idea 3).

### 6. Release pass

- On the release PR (`release/x.y` → `main`), an agent serves the release build, clicks through
  every item of that release in spec §25 plus the main paths, and posts a report with
  screenshots. Advisory, not a gate.
- Then the product owner tests the Vercel preview of the release branch and merges.
- Candidate tool: the e2e MCP server and its GitHub reporter. Try it here first.
- Sound cannot be checked automatically; it stays in the manual test.
