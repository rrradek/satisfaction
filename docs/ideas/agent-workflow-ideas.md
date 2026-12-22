# Ideas for the agent workflow

**Status:** a parking list, nothing here is decided. Written 2026-12-21 after looking at other
projects that drive coding agents from a board. The product owner picks what to try and when.

## Where the ideas come from

| Project | What it is | Size (Dec 2026) |
|---|---|---|
| [board2agent/b2a](https://github.com/board2agent/b2a) | Own Next.js kanban board; dragging a card sets an issue label, which starts Claude Code in GitHub Actions. Todo → Planning (Opus) → In Progress (Sonnet) → Review (Sonnet) → Done; after 3 rejections → Blocked. | 0 stars, 17 commits, built in 3 days, abandoned |
| [weslien/maestro](https://github.com/weslien/maestro) | Go program on your own computer. Polls a GitHub Projects board every 30 s, runs each issue in its own git worktree and tmux session: Research → Planning → In Progress → Validation → Human Review. | 1 star, 19 commits, built in 1 day, abandoned |
| [boatclaw/boatclaw](https://github.com/boatclaw/boatclaw) | npm worker on your own computer for Trello, Jira and Linear. Card in Todo → agent (Claude Code, Cursor, Codex) → PR → AI reviewer → Done or Failed. | 24 stars, ~100 commits, Apr–Jul 2026 |
| Linear cloud coding agent, Cursor, Tembo, Replicas | Paid products: assign an issue to the agent, it opens a PR. | commercial |

All of them are small experiments by one person or closed products. None has the parts we
rely on most: the spec as source of truth, the path guard, merge only by a human, the
versioning rule, `docs/lessons.md`.

## Already done or already ours

- **Separate "Ready to merge" column** (PR #81): clean PRs no longer share **Needs you** with
  blocked cards.
- **Circuit breaker** (b2a: 3 rejections → Blocked): we have `MAX_ROUNDS` = 3 → **Needs you**.
- **Labels instead of Projects events** (b2a found the same): `projects_v2_item` events do not
  reach the workflows; see the 2026-12-11 entry in `docs/lessons.md`.
- **Parallel limit** (maestro `max_concurrent`): we have `MAX_PARALLEL` (default 2).
- **Model per task** (b2a and maestro: Opus for planning, Sonnet for code): we have the
  `model:*` label on the issue (default Sonnet); the reviewer is always Opus.

## Ideas

### 1. Release branch with auto-merge

Agent PRs auto-merge into `release/x.y`, Radek tests the Vercel preview and merges the release
into `main`. Full write-up with the problems to solve and the task list:
[release-branch-auto-merge.md](release-branch-auto-merge.md).

### 2. Second reviewer from another model (OpenAI)

Being built separately. It can be on or off at any time, so always check its current setting
before relying on it. Hard checks (typecheck, lint, tests, build, guard) weigh more than any
reviewer. Details in the release-branch file.

### 3. Cost limit per issue

**Where from:** maestro, `max_budget_per_issue` (default 10 USD). After each phase it adds the
`cost_usd` that Claude CLI reports; when the sum reaches the limit, the card goes to Human
Review. It checks only between phases, so one phase can go over.

**For us:** not needed while we run on the Claude subscription (`CLAUDE_CODE_OAUTH_TOKEN`).
The CLI still reports a cost at API prices, but we do not pay it; the real limit is the
subscription's usage limit. Our brakes today: `--max-turns` (build 150, review 60, fix 50) and
`MAX_ROUNDS`.

**When it matters:** as soon as anything runs on a paid API key, e.g. the OpenAI reviewer or a
switch from the subscription to the API. Then: sum the reported cost per issue (all runs) and
send the card to **Needs you** above a limit set in a repo variable.

### 4. Plan phase per issue (optional)

**Where from:** maestro writes a file per phase in the issue's worktree: `research.md` (what it
found in the code), `plan.md` (tasks, acceptance criteria), `progress.md` (what it did,
commits), `validation.md` (test results, criteria check). The files carry the context to the
next phase and let a human see *why* the agent did what it did.

**For us:** we already have this, per project and done by a human:

| maestro (per issue, by the agent) | us (per project, by Radek with skills) |
|---|---|
| `research.md` | `/interview-me` → the spec |
| `plan.md` | `/spec-driven-development` → `tasks/plan.md`, `tasks/todo.md` → issues |
| `validation.md` | "Acceptance criteria" section in the PR body + the reviewer |

Radek does not want the whole thing automatic yet. A semi-automatic step that fits: for bigger
issues only (e.g. a `plan-first` label), the builder first posts its plan as an issue comment
and the card goes to a **Plan review** column. Code starts only when Radek moves the card on.
For small issues this would only slow things down.

### 5. Ask a question without ending the run

**Where from:** Boatclaw `--interactive`. When the task is unclear, Claude posts a question on
the card and **waits in the same session** for a comment starting with "Answer:", so it keeps
its context.

**For us:** today `QUESTION:` ends the run; after the answer the card goes back to Todo and a
new run starts from zero (`npm ci`, reading the spec and code again). Waiting does not fit
GitHub Actions well: a job is limited to 6 h, waiting uses runner minutes, and an answer the
next day comes too late anyway. **Our way is the better fit for Actions.** Come back to this
only if questions get frequent and the restarts start to hurt.

### 6. Pipeline in one config file

**Where from:** b2a keeps stages, prompts, models and transitions in `.b2a/pipeline.yml`; adding
a stage is one entry, no workflow change. maestro does the same in `WORKFLOW.md`.

**For us:** our prompts live inline in three workflow files. Moving them to files (e.g.
`.github/prompts/build.md`, `review.md`, `fix.md`) would make prompt changes smaller and easier
to review. Low priority; worth doing when we change the prompts often.

## How to use this file

When an idea is chosen, turn it into an issue (or a spec change, for app behaviour) and mark it
here with the issue number. When it is done, move it to "Already done or already ours". Ideas
we decide against stay here with one line on why, so we do not research them again.
