# How the dispatcher gets started

**Status:** option 1 is done (PR #83, 2026-12-21); the rest is a parking list, nothing decided.
Written 2026-12-21 after cards moved to **Todo** waited for hours. The product owner picks
what to try and when.

## The problem

Goal: move 10–20 cards to **Todo** in the evening and have agents pick them up one after
another, each within an hour at most. Radek merging slowly is an accepted bottleneck; nothing
starting at all is not.

How the chain works (see `dispatcher.yml`, `scripts/dispatch.sh`):

- The dispatcher is a plain script. It counts busy slots (cards in **Agent working** or
  **Code review**, `MAX_PARALLEL` = 3), checks `Depends on #N`, and labels startable Todo
  cards `agent:build`, which starts the builder.
- It runs when an issue is closed (a merge), when a Claude build / review / fix run
  finishes, on a schedule, or by hand.
- **Moving a card fires nothing.** The project belongs to a user account, and GitHub sends
  no Projects events to repository workflows.

| We assumed | In reality |
|---|---|
| Moving a card to Todo starts an agent | Nothing happens until the next dispatcher run. |
| The schedule (every 15 min) is the safety net | 32 scheduled runs from 2026-12-12 to 2026-12-21 instead of ~900; gaps of 3–7 hours. |
| After the first card the chain moves by itself | True: 136 runs came from merges and finished agent runs. |
| 20 cards overnight make progress | Only while something is in flight. Starting from idle waited for a random scheduled run. |

The chain only stalls when it starts from idle. The fix is a reliable clock or a real event.

## Actions minutes (public vs private)

From 2026-12-11 to 2026-12-21 the workflows used about 350 minutes (≈ 1000 a month):
dispatcher ~131, review ~78, build ~73, CI ~48, fix ~21. Estimated from run times, not billing.

- **Public repository:** hosted runner minutes are unlimited and free.
- **Private repository, Free plan** (user account or Free organization alike): 2000 minutes a
  month. Today's load fits, about 2× under.
- **Trap:** every job is rounded up to a full minute. Polling the dispatcher every 15 minutes
  *inside Actions* is 96 runs a day ≈ 2900 minutes a month, more than the whole budget. In a
  private repository, polling must happen outside Actions, or be replaced by events.
- The Claude agent itself runs on the Claude subscription, whatever the repository visibility.

## Options

### 1. Dispatcher keeper in GitHub — done (PR #83)

`dispatcher-keeper.yml`: one long job that sleeps until :05 and :35 of every hour (`SLOTS`),
runs the dispatcher with `GITHUB_TOKEN`, and after ~5 h 45 min starts its own next copy
(jobs stop at 6 hours). An hourly schedule revives the chain if it breaks; `concurrency`
keeps one keeper at a time.

- Plus: nothing outside GitHub, no new token, start within 30 minutes.
- Minus: a bit of a hack; occupies one runner all the time, so it is **only free in a
  public repository**. If the chain breaks and the reviving schedule is late, we are back to
  the old waits.

### 2. External cron calling the GitHub API

A free cron service (e.g. cron-job.org) calls `workflow_dispatch` of the dispatcher every
10–15 minutes.

- Plus: minute-level precision, no code changes, setup in ~10 minutes.
- Minus: the token lives with a third party. Use a fine-grained token for this one repository
  with Actions: write only; the worst misuse is running the dispatcher more often.
- In a private repository each run still costs one Actions minute: see the trap above.

### 3. Dispatcher outside Actions (for a private repository)

`dispatch.sh` is only GitHub API calls, so it can run anywhere, e.g. a free Cloudflare Worker
with a cron trigger every 5–15 minutes. Polling then costs no Actions minutes; only real
builds, reviews and CI do.

- Needs a rewrite from bash to JS/TS.
- Vercel Hobby allows a cron only once a day, so it does not fit there.

### 4. Real webhook from the board (needs an organization)

Only organization-owned projects send the `projects_v2_item` webhook. Radek has the Free
organization **RADexp** (admin).

How it works: configured **once** in the organization settings (Settings → Webhooks, event
"Projects v2 items", a URL and a secret). From then on GitHub calls the URL by itself on every
card change, within seconds. Nobody keeps or opens the URL by hand. A small receiver (e.g. a
function on Vercel) checks the signature and, when the Status changed, starts the dispatcher
through the GitHub API.

- Moving 20 cards = 20 calls = 20 dispatcher runs, queued one after another (`concurrency`),
  so nothing starts twice; free slots decide how many start.
- Cards already sitting in Todo are not affected (the webhook reacts to changes only): one
  manual dispatcher run after setup.
- Keep a clock (option 1, 2 or 3) as a safety net in case a delivery is lost.
- Migration steps:
  - Transfer the repository to RADexp and recreate or copy the board: a project cannot change
    owner, and `dispatch.sh` looks for the project linked to the repository.
  - New `PROJECT_TOKEN` with RADexp as resource owner.
  - Install the Claude GitHub App on the organization.
  - Re-point Vercel and other links to the new repository address.
  - Write the receiver (one function with the webhook secret and a token that can only start
    Actions in this repository).
- Open question: check that Actions secrets and variables survive a repository transfer
  before doing it.
- Plus: start within seconds; in a private repository it spends minutes only on changes.
  Best fit for a private variant, combined with option 3 as the safety net.

### 5. Label instead of dragging

Adding a label (e.g. `ready`) fires `issues: labeled`, which a workflow can receive, so the
dispatcher could start at once.

- It cannot be automatic on a card move: something would have to notice the move, which is
  the original problem. The board's built-in workflows can set a status or add items, not
  labels.
- So it only works if Radek adds the label by hand instead of (or as well as) dragging.

### 6. Other private-repository options

- **Self-hosted runner** (Mac, mini PC, small VPS): no minute limit, but the machine must stay
  on and the agent runs on Radek's hardware. GitHub has announced changes to charges for
  self-hosted runners in private repositories; check the current state before choosing.
- **Paid plan or extra minutes:** simplest technically, pay for the overage.
- **Local cron on the Mac** (`launchd` + `gh workflow run dispatcher.yml`): trivial, but only
  works while the Mac is awake, so not for overnight batches.

## Two variants to try

- **Public and free (now):** option 1, with option 2 as a fallback if the keeper turns out
  unreliable.
- **Private (a later version or another project):** option 4 for instant starts plus option 3
  as the clock, so waiting never spends Actions minutes.
