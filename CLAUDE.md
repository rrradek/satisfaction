# CLAUDE.md — rules for coding agents

This repo is built by AI agents (Claude Code GitHub Action) driven from a GitHub Projects board.
The product owner (Radek) writes the spec and tasks, orders work by moving cards, and merges PRs.
You implement exactly one issue at a time and hand it over as one pull request.

## Source of truth

- **Spec:** `docs/specs/satisfaction-spec.md` (Polish). It wins over everything else, including this file
  and the issue text. Section numbers (§N) in issues point there. It is the one spec of the app, kept up
  to date: new work is described there first ("How new work starts" below), and §25 lists what goes into
  each release.
- **Plan and tasks:** `tasks/plan.md`, `tasks/todo.md` hold the MVP plan (T1–T23). Issues after the MVP
  have no task there: the issue itself is the task.
- **The issue** you were given: its goal, acceptance criteria, "Out of scope" and dependencies.
- UI texts in the spec (in quotes) are binding **character for character**, including Polish quotes „…”,
  dashes and punctuation. Copy them, never paraphrase or translate.

## Stack (spec §19–§20)

- Vite 7, React 19, TypeScript 5 (`strict`), plain CSS with variables from `src/styles/tokens.css`.
- State: pure logic in `src/domain` as functions `(state, action, now) → state` (or `{ state, effects }`);
  React reads it through `useSyncExternalStore`. No Zustand, no Redux.
- IndexedDB through `idb`. Dates through `Intl.DateTimeFormat('pl-PL')` and own helpers, no date library.
- Tests: Vitest, `fake-indexeddb` for storage tests. Tests live next to code as `*.test.ts`.
- E2E: Playwright on the built app (spec §21). `e2e/core.spec.ts` guards the core paths (a session and a
  break are saved and shown in the calendar); never weaken it. `e2e/features.spec.ts` gets one test per
  UI-visible feature. Shared steps live in `e2e/helpers.ts`. Time comes from `page.clock`
  (`install` before `goto`, then `runFor`), never real waits. Find elements by role and the Polish UI
  text from the spec. Every UI-visible behaviour change gets an E2E test that would fail without it.
- Lint: ESLint (`eslint.config.js`). Inline `eslint-disable` comments are switched off and fail the lint.
- No runtime requests to external hosts (no web fonts, CDNs, analytics). Everything works offline.

Directory layout (spec §20):

```
src/main.tsx, App.tsx   entry, Timer/Calendar switch, SW registration
src/domain/             pure logic, no React, no DOM, no Date.now()
src/storage/            appState (localStorage), entriesDb (IndexedDB)
src/audio/              sound synthesis and scheduling
src/ui/timer/, src/ui/calendar/   components
src/styles/             tokens.css, timer.css, calendar.css
public/                 manifest.webmanifest, sw.js, icons
```

## Code style

- Everything on GitHub is in **English**: code, identifiers, comments, commit messages, branch names,
  PR titles and bodies, issue comments, review comments and `summary` outputs.
- The only exception is the app's UI texts: they stay **Polish**, copied verbatim from the spec. When you
  quote a UI text in English prose, keep the Polish original in quotes (e.g. the button „Rozpocznij sesję”).
- Time always enters domain logic as an argument `now: number` (ms epoch). Never call `Date.now()` or
  `new Date()` without arguments inside `src/domain`. Tests never depend on the real clock.
- Small, focused modules and functions. Follow the file names suggested in the task ("Files likely touched").
- Prefer explicit types on exported functions. No `any`, no `@ts-ignore`, no `@ts-expect-error`.
- Do not weaken checks to get green: no skipped or deleted tests, no loosened assertions, no lowered
  thresholds, no edits to `tsconfig*.json`, `eslint.config.js` or `vite.config.ts` unless the issue asks for it.

## Commands — run all five before opening or updating a PR

```
npm ci              # once, if node_modules is missing
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e    # Playwright on the built app; first time: npx playwright install chromium
```

All five must pass. If you cannot make them pass within the issue's scope, do not open a PR;
follow "When you are stuck" below.

## How new work starts

For the product owner and for anyone who writes an issue together with the product owner. Spec first, then the issue, then the code.

1. **Ideas** live in the product owner's own notes, outside the repo. The board's **Backlog** holds only
   concrete issues that will be done. No "maybe some day" issues.
2. **Spec:** describe the change in `docs/specs/satisfaction-spec.md`, in the section it belongs to, marked
   with its version (e.g. **[1.2]**), and add it to the release list in §25. Bigger features go through
   `/interview-me` and `/spec-driven-development`, applied to this spec: they add or change sections here
   and never create a second spec file. Small changes are a short edit.
3. **Spec PR** (label `spec`) is merged to `main` **before** the issue goes to **Todo**.
4. **Issue:** links the spec sections (§N), names the confirmed version, and does not add behaviour the
   spec does not have. Then the card moves to **Todo** and an agent builds it.

## Workflow for one issue

In GitHub Actions the workflow does the git plumbing for you: it creates the branch, pushes your
commits and opens the PR from your structured output. You never push or open PRs yourself.
Follow the prompt you were given; this section describes the result it must produce.

1. Read the issue, the spec sections it links, and, for MVP issues, the related task in `tasks/todo.md`.
   If the issue asks for behaviour the spec does not describe, do not build it from the issue alone:
   follow "When you are stuck".
2. Branch: `agent/issue-<N>-<slug>` from the latest `main` (slug: first words of the issue title,
   lowercase with dashes, e.g. `agent/issue-7-t2-formatowanie-czasu-i-odmiana`). Created by the workflow.
3. Implement only what the issue asks. Write the tests the acceptance criteria require.
4. Commit in small logical steps with clear English messages.
5. Run the five checks. Fix until green.
6. **One** PR to `main` (opened by the workflow from your `pr_title` and `pr_body`):
   - **Title:** `#<N>: <short title>` (e.g. `#7: Time formatting and Polish plurals`).
   - **Body** (English), in this order:

```
Closes #<N>

## What this PR changes
<2–5 bullet points>

## How to test
<exact steps for a manual check in the browser: what to click, what should be visible;
 commands to run; mention anything that cannot be verified automatically>

## Acceptance criteria
- [x] <criterion copied from the issue> — <how it is met / which test covers it>
- [ ] <criterion not met yet> — <why>

## Checks
- [x] npm run typecheck
- [x] npm run lint
- [x] npm test
- [x] npm run build
- [x] npm run test:e2e
```

`Closes #<N>` must be the first line and must name exactly one issue.

## Versions and changelog

The app has a version, shown in the bottom-left corner. The MVP was **1.0**, logging sessions to Radek Lab
was **1.1**. The version lives in `package.json` (e.g. `"1.1.2"`; the UI drops a trailing `.0`). Every release is
planned in spec §25 and described in `CHANGELOG.md` (English, newest on top, one `## [x.y] - YYYY-MM-DD`
heading per release).

- **When:** every bigger change to the app (a new feature or screen, a visible behaviour change, a data or
  storage change) is a release. Bug fixes, refactors, tests and docs are not, unless the product owner says so.
- **Number:** usually the minor (`1.1` → `1.2`), the patch (`1.1.1`) for a small change. A major (`2.0`) only for
  a really huge change. **The product owner confirms every number.** Whoever writes the issue proposes the
  number to the product owner first and puts the confirmed number in the issue. Never choose it alone.
- **What the PR does:** bump `version` in `package.json` and add the entry to the top of `CHANGELOG.md`
  in the same PR as the change, with the date of the PR. One short bullet per user-visible change.
- **If the issue names no version** but the change looks like a release: do not guess. Follow "When you are
  stuck": post a `QUESTION:` with your proposed number and why, and finish with status `question`.
- Do not touch the version for changes that are not releases.

## Review fix rounds

A reviewer agent comments on your PR. When a comment starting with `@claude` lists blockers:

- Fix **only** the listed blockers, on the **same branch** of the same PR. Do not open a new PR.
- Run the five checks again and commit. The workflow pushes and posts your `summary` as the reply.
- In `summary`, say what you changed for each blocker. If you disagree with a blocker
  (e.g. it contradicts the spec), say so with the spec section; do not silently ignore it.
- A fix round is limited (`MAX_ROUNDS`, default 3). After that the product owner decides.

## When you are stuck or the spec asks to ask first

You cannot ask the product owner in real time. Instead of guessing:

- Situations that require asking (spec §23 "Najpierw zapytaj"): a new dependency outside §19, a change to
  the data model or storage keys, a deviation from texts or behaviour in the spec, anything from the
  "Deferred" list, a spec that is contradictory or silent on something the task needs.
- In such a case: **do not open a PR**. As the builder, post one comment on the issue that starts
  with `QUESTION:`, states the problem, the options you see and your recommendation; as the fixer,
  put the same in `summary`. Then finish with status `question`. The workflow moves the card to
  "Needs you".

## Lessons learned

`docs/lessons.md` collects what we learned from bigger changes to the process, the workflows and
the tooling: what happened, why, what we changed and the rules that follow from it.

- Read it when your task touches the agent workflow, the board or the build setup.
- When a big change to the process or tooling taught us something we would otherwise repeat, add one
  entry at the top of that file in the same PR as the change, in the format the file describes.
  Small fixes do not need an entry.
- Agents working on an app issue do not edit `docs/lessons.md`; if you think a lesson is worth
  recording, mention it in the PR body instead.

## Forbidden — never do these

- Merge any PR, approve PRs, push to `main`, rebase or force-push `main`.
- Edit the spec or plan: `docs/specs/**`, `tasks/**`. Spec changes are made only by the product owner
  in a separate PR labeled `spec`.
- Edit `.github/**` (workflows), `scripts/**`, `.claude/**`, `CLAUDE.md`. The workflows refuse to
  push a branch that changes these paths (`scripts/guard-paths.sh`).
- Push, switch branches, open/close/merge PRs, or write `@claude` in any comment.
- Touch other issues or their PRs, change labels, move board cards, close or reopen issues
  (the workflows do that).
- Work on issues labeled `human` (design and manual QA tasks).
- Add dependencies outside spec §19, external runtime resources, analytics, or anything that sends
  data off the device.
- Commit secrets, tokens or `.env` files.
- Include more than one task in a PR, or mix code with spec changes.
