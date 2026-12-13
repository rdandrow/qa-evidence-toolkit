---
name: audit-pr
description: Audit a pull request or branch that another agent (or person) wrote - an independent second read for bugs its own review and tests missed, with each finding reproduced before it's fixed, fixes pushed to the audited branch, and a report in a fixed format. Use when asked to "audit this PR", "audit this branch", "check this PR for underlying issues", "second opinion on this branch", or "cross-check another agent's work". Not for reviewing your own diff before a commit (that's /code-review and kit-testing:review-tests).
---

An audit is a second read by someone who didn't write the code. Its value is what the author's
own review couldn't see, so it looks where that review is weakest, and it claims only what it
reproduced. This skill holds nothing about any one repo: the repo's facts are in
`.claude/project-profile.md` (**Audit**, **Test**, **Branching**, **Browser**, **CI**). If the
profile has no **Audit** section, go on without it and say so in the report.

## 1. Set up

- Read the PR (`gh pr view`: state, base, checks) and the profile sections above. Fetch, and
  be on the audited branch with a clean tree. Note the head commit: the report names it.
- **Read the earlier audit reports on the PR** (comments headed "Audit report"), for what
  was already checked. **Don't read the author's review notes or the PR's claims about what
  was verified until section 5**: an auditor handed conclusions tends to confirm them.
- Load the conventions skills for the areas the diff touches (the repo's `CLAUDE.md` lists
  them). They say what the code is supposed to do, and they record the traps met before.
- **Read the whole diff yourself**, source before tests. Delegate only side questions
  (`kit-agents:delegate`): the read is the audit.

## 2. Look through each lens

Go through all of these, then the profile's **Audit → Lenses** for the ones this repo has
added. For each, write down what you checked, even when it held: that's half the report.

1. **Paths no test takes.** List what a person can now do (each button, menu item, shortcut,
   each view it can be reached from) and find the test for each
   (`kit-agents:coverage-assessor` does this well). An untested path gets run by hand.
2. **State that outlives its screen.** Whatever is kept outside a view (a message, a
   selection, a load on the way, a registered listener): what happens to it when the view
   changes, unmounts, or comes back? And the reverse: what did a view register that's gone
   when another one needs it?
3. **Awaits.** For each `await` in an action: a second press before it resolves; the state it
   read before, used after; what it shows if the thing it was acting on is gone.
4. **Seams between modules.** Where one module depends on the exact form of another's output
   (a format, an escape, an order, an id): feed the consumer the producer's edge cases, not
   only the samples the tests share.
5. **Claims about the platform.** A permission, a sandboxed API, how a browser or OS treats
   an input, what a default is. Probe it (`kit-agents:delegate`, section 4); don't take the
   comment's word.
6. **No-ops and identity.** Actions that should change nothing; equality by content against
   equality by reference; work done on every key press against large data.
7. **Untrusted text.** Anything a person or a file supplies that's shown, exported, or
   matched by a pattern: long input, markup, text shaped like the app's own markers.
8. **The tests themselves.** Run `kit-testing:review-tests` (full mode) on the branch's
   tests. This step is not optional: say so plainly if it was skipped.
9. **Docs the diff made false.** "Only", "not yet", "the one place that" in comments, skills
   and the profile, near what the diff added.

## 3. Confirm before fixing

A finding is **confirmed** when you made it happen: a failing test, a scratch probe that
prints the wrong result, or the running app (`kit-dev:run-locally`,
`kit-browser:browser-check`). Everything else is a suspicion.

- Probe with the cheapest thing that can show it: a scratch script that imports the module
  (keep it in the scratchpad, not the repo), then a throwaway spec, then the browser. The
  profile's **Audit → Probes** says what this repo offers.
- A suspicion you couldn't reproduce goes in the report as **not confirmed**, with what you
  tried. Don't fix it, and don't promote it.
- A probe that shows the code is right is a result too: it goes under **checked and held**.

## 4. Fix what's confirmed

- Fixes go **on the audited branch**, pushed to its existing PR (profile → **Branching →
  Audit fixes**), when the person asked for fixes. Otherwise report only.
- Test first: the failing test, then the fix, then reproduce again the way you confirmed it.
  One commit per finding, its message saying what was wrong and how it showed.
- Fix what's confirmed and small. A finding that needs a product decision, changes a model,
  or belongs to a later step goes under **not fixed**, with the choice to make.
- Run the profile's gates before pushing, and read each result. Name any gate you didn't run
  (an e2e suite, a desktop suite). After the push, `kit-ci:watch-pr-ci`, or say CI wasn't
  watched.
- Each confirmed finding leaves a line where the next author will read it: the conventions
  skill's traps for that area. If it's a kind of bug no lens above would have led to, add a
  lens to the profile's **Audit → Lenses**, and a Kit candidate if it isn't about this repo
  (`.claude/kit-candidates.md`).

## 5. Report

Now read the author's review notes and the PR body, and drop anything already found there.
Then report in this form, to the person and as a PR comment (ask before posting unless
they've said to post), so the next audit starts from it:

```
## Audit report: <branch> at <short sha> (<date>)

**Fixed** (<n>): for each, what was wrong, how it was reproduced, the commit.
**Checked and held**: each lens, and what was run or read for it.
**Not fixed, your call**: each with the choice to make.
**Not confirmed**: suspicions, with what was tried.
**Not checked**: lenses or gates skipped, and why.
```

Every line says how it's known: "reproduced in the browser", "probe script", "read only".
"Read only" is the weakest and should be the shortest list. Don't write "no issues found":
write what was checked.
