# Release branch with auto-merge

**Status:** proposal, not decided. Written 2026-12-21 after the agent-workflow research
(see [agent-workflow-ideas.md](agent-workflow-ideas.md)). The product owner decides whether,
when and in what shape we do this. Where this fits in the order of work: [autonomy-roadmap.md](autonomy-roadmap.md), step 5.

## The idea in short

Today every agent PR goes to `main`, and Radek merges each one by hand, even the small ones.

Proposed: agent PRs go to a **release branch** (e.g. `release/1.2`) instead of `main`. When a PR
passes every gate (checks, guard, reviewer), the workflow **merges it into the release branch
automatically**. Radek no longer merges single tasks. When the release has all its features,
Radek tests the whole thing on the Vercel preview of the release branch and merges
`release/1.2` → `main` by hand. `main` stays under human control; only the release branch is
automatic.

```
Today:     issue → agent PR → review → Ready to merge → Radek merges → main

Proposed:  issue → agent PR → review → gates pass → auto-merge → release/1.2
                                                                     │
                                       Vercel preview of release/1.2 │ Radek tests the whole release
                                                                     ▼
                                            release PR → Radek merges → main (version 1.2)
```

Why: fewer clicks for small tasks, versions become real feature bundles (no 1.1.1, 1.1.2 for
every small change), and testing happens on the complete release, not on single PRs.

## Rule: hard checks weigh more than reviewers

Auto-merge is safe only as far as the automatic gates are. The order of trust:

1. **Hard checks** (decide alone, a reviewer can never override them): `npm run typecheck`,
   `npm run lint`, `npm test`, `npm run build`, the forbidden-path guard, no merge conflicts,
   PR up to date with the release branch.
2. **Reviewer agent** (Opus): `VERDICT: CLEAN` is required, but it is an extra filter, not the
   main safety net.
3. **Second reviewer from another model** (OpenAI): optional, see below.

If something slips through, the first fix is a better test or check, not another reviewer.

## Second reviewer (OpenAI): optional, check before you rely on it

A reviewer from OpenAI is being built separately. It may stay, be switched on and off, or be
replaced by another workflow. **Do not assume it is running.** Before a release relies on it:

- check the repo variables (Settings → Secrets and variables → Actions → Variables) and the
  README to see which reviewers are on right now;
- if it is on, auto-merge should need both verdicts CLEAN; if it is off, only the Opus one.

It should have its own on/off variable, and the README should say what the current setting is.
It costs API tokens (no subscription in CI as far as we know), so it also brings back the
question of a cost limit (see the ideas file).

## Problems to solve first

### 1. Version and CHANGELOG

Today each release-worthy PR bumps `package.json` and adds a `CHANGELOG.md` entry
(CLAUDE.md, "Versions and changelog"). With several PRs into one release branch, every PR edits
the same top lines and the second one always conflicts.

Proposal:
- Feature PRs **do not touch** `package.json` version or `CHANGELOG.md`.
- The **release PR** (`release/1.2` → `main`) bumps the version once and writes the changelog
  entry from the list of PRs merged into the release branch
  (`gh pr list --base release/1.2 --state merged`).
- Small patch releases (1.1.1) disappear; changes wait for the next release. Exception: a real
  hotfix can still go straight to `main` by hand.
- The version number is still confirmed by the product owner, now once per release branch
  (the branch name carries it).

### 2. Conflicts between PRs and reviews of stale diffs

Two agents work at the same time (`MAX_PARALLEL` = 2). PR A and PR B both start from the
release branch. A is auto-merged. B was reviewed against the release branch **without A**, so:
- B may now conflict with A, or
- B merges cleanly but breaks together with A (e.g. both change the same function), and nobody
  reviewed or tested that combination.

Proposal:
- Before auto-merge, B must be **up to date** with the release branch (GitHub ruleset "require
  branches to be up to date", or the workflow checks it).
- If it is not: update B with the release branch (merge, never force-push), then **CI and the
  review run again** on the new diff. This re-review must not count as a fix round
  (`MAX_ROUNDS`).
- If the update conflicts: agents cannot resolve it today (`git merge` is disallowed for them),
  so the card goes to **Needs you**. Later maybe a fixer round that is allowed to merge.
- Dependencies (`Depends on`) already serialise related tasks; it helps to keep issues that
  touch the same files in one chain.

### 3. Issues do not close on a merge into a non-default branch

`Closes #N` closes the issue only when the PR is merged into the **default branch** (`main`).
After a merge into `release/1.2` the issue stays open, so:
- the card does not move to **Done**;
- the dispatcher, which waits for closed dependencies (`issues: closed`), never starts the next
  tasks in the chain.

Proposal: a workflow step after the auto-merge closes the issue itself (`gh issue close`) and
moves the card, to **Done** or to a new column like **In release**. The dispatcher then works
as today.

### 4. `main` is hard-coded in the workflows

`claude-build.yml` creates the branch from `main`, runs the guard against `origin/main` and
opens the PR with `--base main`. New tasks must start from the release branch, otherwise they
do not see the features merged before them. Proposal: one repo variable, e.g.
`RELEASE_BRANCH`, used by the builder, the guard and the reviewer; empty = today's flow on
`main`.

### 5. Who merges

CLAUDE.md says agents never merge. That stays true for the agent itself: the **workflow** merges
after the gates, and only into `release/*`, never into `main`. CLAUDE.md and README need to say
this clearly. "Allow auto-merge" is off in the repo settings today; either switch it on with a
ruleset on `release/*` that requires the checks, or let the workflow call `gh pr merge` itself
with `PROJECT_TOKEN` after it has checked the gates.

### 6. Vercel preview of the release branch

**Checked 2026-12-21: yes, this already works.** The Vercel project `satisfaction-web` (scope
`radeks-projects-e1995edd`, never `radek-pro`) is connected to the GitHub repo. Every pushed
branch gets a preview build, with no branch filter and no `vercel.json`. The push of
`docs/release-branch-ideas` built a preview within a minute and posted a "Vercel" status on the
commit. A `release/1.2` branch will get one too.

- **Stable URL per branch:** besides the per-commit URL, each branch gets an alias of the form
  `satisfaction-web-git-<branch>-radeks-projects-e1995edd.vercel.app`, which follows the
  latest commit on the branch. Long branch names are shortened with a hash, so take the exact
  alias from the deployment (`vercel inspect <url>`) or from the Vercel status on the commit.
- **Login needed:** previews are behind Vercel Deployment Protection (redirect to
  `vercel.com/sso-api`). To test on the phone, log in to Vercel there, or switch protection
  off for previews in the project settings. Production on `main` is not affected.

### 7. Kill switch

One variable, e.g. `AUTO_MERGE_ENABLED`. `false` = today's flow: the clean PR lands in **Ready to
merge** and waits for Radek. This is also how we test the new flow on one release first.

## What would have to be done (in order)

- [ ] Decide: do we do this, and on which release first (e.g. 1.2).
- [ ] Change the versioning rule in CLAUDE.md: version and changelog only in the release PR.
- [ ] Add `RELEASE_BRANCH` and make builder, guard, reviewer and fixer use it instead of `main`.
- [ ] Add the "up to date with the release branch" gate and the re-review after an update
      (not counted as a fix round); conflicts → **Needs you**.
- [ ] After a merge into the release branch: close the issue, move the card (**Done** or
      **In release**).
- [ ] Auto-merge step behind `AUTO_MERGE_ENABLED`, only into `release/*`, only when all hard
      checks pass and the reviewer(s) that are switched on say CLEAN.
- [x] Check the Vercel preview for `release/*`: every branch gets one (see problem 6).
      Left to decide: log in on the phone, or turn off preview protection.
- [ ] Release PR routine: bump the version, write the changelog from merged PRs, test the
      preview, merge to `main`.
- [ ] README and CLAUDE.md: describe the flow, the variables and their current values.
- [ ] Entry in `docs/lessons.md` after the first real release done this way.

## Open questions

- One release branch at a time, or one per version in parallel?
- What happens when testing the release finds a bug: fix issue on the release branch (agent
  flow as usual) or revert the merge?
- Does the second reviewer stay, and if yes, is it required for auto-merge or only advisory?
