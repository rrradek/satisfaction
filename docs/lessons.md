# Lessons learned

What we learned from bigger changes to how this repository is built: the agent workflow,
the board, the tooling. One entry per lesson, newest first.

Each entry has: the date, what happened, the cause, what we changed, and the lessons
themselves (short rules to follow from now on). Add an entry when a change was big enough
that we would otherwise repeat the mistake; small fixes do not need one.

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
