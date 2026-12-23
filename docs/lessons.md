# Lessons learned

What we learned from bigger changes to how this repository is built: the agent workflow,
the board, the tooling. One entry per lesson, newest first.

Each entry has: the date, what happened, the cause, what we changed, and the lessons
themselves (short rules to follow from now on). Add an entry when a change was big enough
that we would otherwise repeat the mistake; small fixes do not need one.

---

## 2026-12-23: The reviewer had no browser and still said CLEAN

**What happened.** The first real review with a browser (PR #101, after #97) had no browser tools.
The reviewer said so in its comment, judged the code only and ended with `VERDICT: CLEAN`; the
card went to **Ready to merge**. A second reviewer with a browser found three blockers.

**Cause.** `claude-review.yml` passed the browser setup as a file (`--mcp-config <path>`).
`claude-code-action` adds its own inline config for the inline-comment tool, and when it merges the
two it silently drops the file (anthropics/claude-code-action#1544). The spike (#93) worked because it used
inline JSON and no inline-comment tool. #97 changed both and was checked only locally, without
the action. Nothing in the workflow checked that the browser was used.

**What we changed.**
- The browser config is passed to the action as inline JSON.
- The workflow counts the pages the reviewer opened. For a PR that changes `src/` or `public/`,
  `CLEAN` with none opened goes to **Needs you**, with a warning in the run.

**Lessons.**
1. Pass `--mcp-config` to `claude-code-action` as inline JSON, never as a file path.
2. When an agent must use a tool, let the workflow check that it did. A note in the agent's
   comment stops nothing.
3. If the real workflow differs from the spike that proved it, the difference is untested.

---

## 2026-12-22: The spec came after the issue

**What happened.** After the MVP, two issues (#78 version label, #84 edge flash) were written
before the spec described them. Each said "the spec does not describe this yet; this issue is the
source of the behaviour". The spec note for #84 was added only afterwards (#85), and `tasks/`
stopped at T23, so for a while the issue was the only description of new behaviour.

**Cause.** The rule "behaviour first in the spec, then in code" (spec §23) did not say when the
spec change has to land, and the spec file was still named and framed as a one-off MVP document
(`satisfaction-mvp.md`, with markers relative to an old prototype), so adding to it felt optional.

**What we changed.**
- The spec is `docs/specs/satisfaction-spec.md`: one living spec, no prototype markers, new items
  marked with their version (e.g. **[1.2]**), and §25 lists what goes into each release.
- CLAUDE.md, "How new work starts": spec PR merged to `main` before the issue goes to **Todo**;
  builders do not build behaviour that exists only in the issue.
- Ideas stay outside the repo; the **Backlog** column holds only concrete issues.

**Lessons.**
- An issue never introduces behaviour. It points to a spec section that is already merged.
- One spec file, updated in place. Versions live in markers and §25, not in file names.

---

## 2026-12-11: The dispatcher must not rely on GitHub's schedule

**What happened.** After the first real batch (#14, #15, #18) cards in **Todo** never started
on their own. Every dispatcher run was started by hand from the Actions tab. #18 waited for a
free slot, the slots freed up a few minutes later, and still nothing happened for over an hour.

**Cause.** `dispatcher.yml` had only one automatic trigger: `schedule` with
`*/15 * * * *`. GitHub never ran it: the repository had 0 runs with event `schedule` in about
17 hours. Disabling and re-enabling the workflow did not help. GitHub's schedule is best
effort: runs can be late or skipped, and for a new workflow they may not start at all for a long
time. Moving a card on the board did not help either: Projects v2 item events (a card moved to
**Todo**) are not delivered to workflows in a repository with a user-owned project.

**What we changed** (#50):
- The dispatcher also runs when an issue is closed (a merged agent PR frees a slot and unblocks
  the issues that depend on it) and when a **Claude build**, **Claude review** or **Claude fix**
  run completes (the card changes status). Skipped runs are ignored.
- The schedule stays as a safety net, moved off the quarter hours (`7,22,37,52 * * * *`).
- README describes the triggers and what still needs a manual run.

**Lessons.**
1. Never make a GitHub `schedule` the only trigger for something the process depends on.
   Drive the process by events and keep the schedule as a fallback.
2. Moving a card on the board fires nothing. The first card of a batch needs one manual
   dispatcher run (Actions → **Dispatcher** → Run workflow); after that the chain moves on
   events.
3. Check a trigger by its runs, not by its config: in Actions filter **Event → schedule**
   (shown as "Scheduled"; manual runs show "Manually run by …"). An empty list means it never
   fired.
4. Use the dispatcher's **dry run** to see its decisions (free slots, dependencies, who would
   start) without changing anything.
5. A card in **Todo** starts as soon as its `Depends on` issues are closed and a slot is free,
   not in board order. When planning a test of the chain, check the dependencies first.
