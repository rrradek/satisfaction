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
| 1 | One living spec, spec-first rule, release list in spec §25 | done (#91) | CLAUDE.md "How new work starts" |
| 2 | E2E foundation (Playwright) | done with spec PR #94 and setup PR #95 (6 tests: 5 core, 1 feature; CI job `e2e`, Google Chrome preinstalled on the runner) | below |
| 3 | Reviewer runs the app | built (#97); the first real review (PR #101) had no browser, fixed after it; next real review still to watch | below |
| 4 | Second reviewer from another model (OpenAI) | Codex reviews agent PRs (first: PR #101); shared decision with Claude built, first real run still to watch | below, README "Second reviewer (Codex)" |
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

**Checked 2026-12-22 (spike, draft PR #93, closed).** A throwaway workflow built the app, served
it with `vite preview`, and ran `anthropics/claude-code-action@v1` (Sonnet) with Playwright MCP.
The agent opened the timer, clicked „Rozpocznij sesję”, saw the `run` phase, opened the
calendar and saved two screenshots: 11 turns, 14 s of agent time, $0.08 as reported by the
action, about 3 min for the whole job. What it takes:

- Install the browser that Playwright MCP expects, not a plain `playwright install`
  (that one installs another Chromium build and the MCP cannot find it):
  ```yaml
  - run: |
      npx -y playwright@latest install-deps chromium
      npx -y @playwright/mcp@latest install-browser chrome-for-testing
  ```
- Serve the build in the background and wait for it:
  `nohup npx vite preview --port 4173 --strictPort &`, then poll with `curl`.
- Give the agent the MCP server and allow only its tools:
  ```
  --mcp-config '{"mcpServers":{"playwright":{"command":"npx","args":["-y","@playwright/mcp@latest","--headless","--isolated","--browser","chromium","--output-dir","/tmp/pw-out"]}}}'
  --allowedTools "mcp__playwright__*,..."
  ```
- Screenshots with a plain file name land in the workspace root, not in `--output-dir` (only the
  page snapshots go there). Upload them from the workspace as a workflow artifact.
- The action does not run on `push` events ("Unsupported event type"); `pull_request` works.
- A workflow file that is not yet identical on `main` makes the action skip itself (OIDC
  validation), so a PR that changes `claude-review.yml` does not get a real review of itself.
  `github_token: ${{ github.token }}` bypasses that check; useful for a spike, not needed once
  the file is on `main`.
- Try `--browser chrome` (the Google Chrome preinstalled on the runner, as the E2E job uses):
  it would skip both install lines above. Not tested in the spike.
- Pin `@playwright/mcp` to a version instead of `@latest` when this goes into the reviewer.
- The calendar screenshot showed only the hour grid (the week heading was scrolled out of view)
  and the live block's time label looked drawn twice. Not checked further; worth a look in
  the first real review.

**Built 2026-12-22.** `claude-review.yml` now has a step that, for PRs changing `src/` or
`public/`, serves the PR's `dist/` with `vite preview` and gives the reviewer Playwright MCP
`0.0.88` with the preinstalled Google Chrome (`launchOptions.channel: chrome`, `pl-PL`,
`Europe/Warsaw`, service workers blocked, via a `--config` file; checked locally). No browser
install step. Max turns 40 → 60. Screenshots `review-shot-*.png` go to the artifact
`review-screenshots`. The prompt also asks the reviewer to check that the PR's E2E tests test
the criteria and that none was removed or loosened. To watch on the first real PRs: cost, run
time, whether the reviewer finds UI problems the tests missed.

**First real review 2026-12-22 (PR #101).** The reviewer had no browser: the action dropped our
MCP config (see `docs/lessons.md`, 2026-12-23). The config is now passed as inline JSON, and a
`CLEAN` verdict without the app being opened goes to **Needs you**.

### 4. Second reviewer (OpenAI)

How it plugs in, so steps 3 and 5 do not need to change:

- Its own on/off repo variable, `OPENAI_REVIEW_ENABLED`. Never assume it is on.
- It ends its review with the same verdict line as the Claude reviewer: `VERDICT: CLEAN` or
  `VERDICT: BLOCKERS`.
- Auto-merge (step 5) needs `CLEAN` from **every reviewer that is switched on**.

**Built 2026-12-23.** Codex runs as a scheduled ChatGPT task on the product owner's subscription (no API
cost, no computer needed), reads the diff and also clicks through the app.

- `claude-review.yml` waits up to 20 minutes for its comment on the same commit and makes one
  decision for both reviewers. Blockers from both go to the fixer together and count as one round.
- Considered and rejected: Codex starting the fixer itself with an `@claude` comment. The two
  reviewers would then move the card independently (Claude's `CLEAN` could show **Ready to merge**
  while a fix is running), blockers found at the same time would become two fixes, and
  `MAX_ROUNDS` would not count Codex's rounds.
- To watch on the first real PRs: how often Codex does not answer in time (subscription limit), and
  whether its blockers are real.

### 6. Release pass

- On the release PR (`release/x.y` → `main`), an agent serves the release build, clicks through
  every item of that release in spec §25 plus the main paths, and posts a report with
  screenshots. Advisory, not a gate.
- Then the product owner tests the Vercel preview of the release branch and merges.
- Candidate tool: the e2e MCP server and its GitHub reporter. Try it here first.
- Sound cannot be checked automatically; it stays in the manual test.
