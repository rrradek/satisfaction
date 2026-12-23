# Satisfaction

Satisfaction is a focus timer PWA with a calendar of work sessions, built by AI agents from a GitHub Projects board. The project is a work in progress, and the app's UI texts are in Polish. The product spec is in [docs/specs/satisfaction-spec.md](docs/specs/satisfaction-spec.md).

## How the agents work

Work is driven from the [Satisfaction project board](https://github.com/users/rrradek/projects/1). One task = one issue = one pull request.

| Column | Meaning |
|---|---|
| **Backlog** | Concrete issues that will be done, not ordered yet. Ideas stay outside the repo until their spec change is written. Agents ignore it. |
| **Todo** | Ordered by the product owner. The dispatcher starts these when their dependencies are closed. |
| **Agent working** | The builder agent (or the fixer) is working on the issue. |
| **Code review** | A PR is open; CI and the reviewers (Claude and, when switched on, Codex) are checking it. |
| **Needs you** | The agents stopped and need a human decision: a question, a failure or the round limit. |
| **Ready to merge** | Clean PR: every reviewer that is switched on found no blockers and all checks pass. Waiting for the product owner to merge. |
| **Done** | Issue closed (the PR was merged). |

Flow: the **dispatcher** (`dispatcher.yml`, when an issue is closed or an agent run finishes, on a schedule, or by hand) labels a Todo issue `agent:build` → the **builder** (`claude-build.yml`) implements it on `agent/issue-<N>-…`, opens the PR and links it at the top of the issue → **CI** (`ci.yml`) runs typecheck, lint, unit tests, build, the E2E tests (Playwright, `e2e/`) and the forbidden-path guard → the **reviewer** (`claude-review.yml`, Opus) comments and gives a verdict; for a PR that changes `src/` or `public/` it also opens the PR's build in Google Chrome (Playwright MCP), clicks through the acceptance criteria and attaches screenshots to the run (if it could not open the app, a clean verdict does not count and the card goes to **Needs you**); with `OPENAI_REVIEW_ENABLED` it then waits for the second reviewer, **Codex** (below), and decides for both → on blockers from either it asks the **fixer** (`claude.yml`) with an `@claude` comment, up to `MAX_ROUNDS` times → the product owner merges.

Agents never merge, never push to `main`, and never change the spec, `tasks/`, workflows, `scripts/` or `CLAUDE.md`. Rules for the agents are in [CLAUDE.md](CLAUDE.md).

### Labels

| Label | Meaning |
|---|---|
| `model:haiku` / `model:sonnet` / `model:opus` | Model for the builder and fixer (default `sonnet`). The reviewer always uses Opus. |
| `human` | Design or manual QA task; agents skip it. |
| `agent:build` | Set by the dispatcher; starts the builder. |
| `agent:failed` | The run failed; the dispatcher retries at most 2 times, at least 30 minutes apart. |
| `needs-human` | The agents stopped (question, guard, round limit); nothing restarts it automatically. |
| `round-1` … `round-3` | Fix rounds requested by the reviewer. |
| `spec` | Spec change made by the product owner; agents do not review it. |

### Switches (repository variables)

Settings → Secrets and variables → Actions → Variables.

| Variable | Default | Effect |
|---|---|---|
| `AGENTS_ENABLED` | `false` | Master switch. `false` stops new dispatcher, builder, reviewer and fixer runs (running ones finish; cancel them in Actions to stop at once). |
| `FIX_LOOP_ENABLED` | `true` | `false`: blockers go straight to **Needs you** instead of the fixer. |
| `MAX_ROUNDS` | `3` | Fix rounds per PR before **Needs you**. |
| `OPENAI_REVIEW_ENABLED` | `false` | `true`: **Ready to merge** also needs a clean Codex review of the same commit. Set it to `false` when the ChatGPT limit runs out or the task is paused; Claude then decides alone. |
| `MAX_PARALLEL` | `2` | Issues in **Agent working** + **Code review** at the same time. |

### Second reviewer (Codex)

A second model reviews every agent PR on the product owner's ChatGPT subscription, at the same time as Claude. It is the scheduled task **Codex PR review** in ChatGPT, not a workflow here: it starts when a PR titled `#<N>: …` is opened or gets new commits, reads the diff, clicks through the built app in a cloud browser and posts one comment that starts with `## Codex review`, names the commit and ends with `VERDICT: CLEAN` or `VERDICT: BLOCKERS`.

After its own review, `claude-review.yml` waits up to 20 minutes for that comment (`scripts/codex-review.sh`) and makes one decision:

| Claude | Codex | Result |
|---|---|---|
| clean | clean | **Ready to merge** |
| blockers from either or both | | One `@claude` fix request with all of them, one round, **Agent working** |
| clean | no review in time | **Needs you** |
| blockers | no review in time | Claude's blockers go to the fixer; Codex reviews the next commit |

Only a comment posted through the ChatGPT app by the repository owner counts. The Codex comment never starts a fix by itself.

### Running a batch

1. Check that `AGENTS_ENABLED` is `true`.
2. Move 2–3 cards from **Backlog** to **Todo**, only issues whose spec change is already merged (CLAUDE.md, "How new work starts"). Pick issues whose `Depends on` issues are closed; others wait in Todo until they are.
3. Optional, to start now: Actions → **Dispatcher** → Run workflow. Moving a card fires no event the workflows can receive, so otherwise the cards wait for the next dispatcher run: an issue closed, an agent run finished, or the **Dispatcher keeper** at :05 and :35 of every hour (at most 30 minutes). After the first batch the chain moves on by itself: each merge closes an issue and runs the dispatcher.
4. Review each PR that lands in **Ready to merge** and merge it. The card moves to **Done** and the next issues in the chain become available. Cards in **Needs you** need your decision first.

To restart an issue that is in **Needs you** (failed, a question, round limit): answer or fix what is needed, then move its card out of Todo and back to **Todo**. To ask the fixer for a change yourself, write a PR comment that starts with `@claude` (it does not count as a review round).

### Known limitations

- GitHub's schedule is best effort: runs can be late by hours or skipped altogether (in practice 3–4 runs a day instead of 96), so the dispatcher does not rely on it. **Dispatcher keeper** (`dispatcher-keeper.yml`) is one long job that sleeps until :05 and :35 of every hour, runs the dispatcher, and after almost 6 hours starts its own next copy; its hourly schedule restarts the chain if it breaks. Start it once by hand (Actions → **Dispatcher keeper** → Run workflow). It keeps one runner busy all the time, which is free only in a public repository. Cancelling a keeper run stops the chain until the schedule revives it; to stop it for good, disable the workflow.
- GitHub disables scheduled workflows in a public repository after 60 days without activity; re-enable **Dispatcher** in the Actions tab.
- `PROJECT_TOKEN` is a classic personal access token (`repo`, `project`, `read:org`, `read:discussion`) that expires after 90 days. Renew it and update the secret, or the board and the agent chain stop working.
- PRs, `@claude` fix requests and fix pushes appear under the product owner's account, because they use `PROJECT_TOKEN`: events made with `GITHUB_TOKEN` do not start other workflows, and the Claude app token is revoked when the agent step ends.
- `Depends on #N` is plain text in the issue description; GitHub's own "Blocked by" relationships are not used.
- Agents run on the product owner's Claude subscription; its usage limits apply. A run cut off by a limit is retried by the dispatcher.
