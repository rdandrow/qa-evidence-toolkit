# Kit candidates

<!--
General lessons from this repo that could improve the shared kit skills. The
work-step and wrap-up skills add them; the kit's harvest step reads them, brings each one into the
kit without project names, and reports the new status of each line it decided.
They live here, not in the project profile, so the skills that read the profile
don't read this list too.

Format, one line each:
  - KC-<n> [<status>] YYYY-MM-DD (<target>): <lesson>. Evidence: <commit/PR/what happened>

<target> is the kit skill the lesson would change (kit-dev:run-locally). For a
procedure or guidance no kit skill holds, it is "new: <plugin>:<name>", the skill it
could become, and the lesson names the local skill it lives in here, if there is one
(.claude/skills/<name>/).

<n> counts up in this file: the next ID is one more than the highest here. Two
branches can pick the same number at once; the harvest renumbers the later line.
Status is one of:
  open               waiting for a harvest
  covered kit#<PR>   the kit took it in that PR
  deferred           the kit is waiting on a condition the harvest named (a
                     decision, a prototype, usage data). The harvest's report
                     says which, and the kit keeps the date it looks again
  declined           the kit won't take it; it stays a note for this repo
A covered line shrinks to
  - KC-<n> [covered kit#<PR>] YYYY-MM-DD (<target>): <one-line summary>
with no Evidence part: the kit now holds the lesson. If it named a local skill, the
summary keeps that path ("Local skill: .claude/skills/<name>/."), and the local
skill is deleted once this repo has the kit's. Deferred and declined lines keep
their evidence (a later harvest weighs it again, and a declined line stays this
repo's note). Never delete a line, so its ID isn't reused. Lines in the older
format (no ID) are still read; they get IDs when a harvest's report is applied.
-->

- KC-13 [covered kit#38] 2026-12-03 (kit-ci:dependency-upgrades): check several Dependabot PRs pairwise with git merge-tree and merge in a chosen order
- KC-14 [covered kit#38] 2026-12-03 (kit-ci:dependency-upgrades): "before" is the base lockfile's version, with a planted violation when both print nothing
- KC-15 [covered kit#38] 2026-12-03 (kit-ci:dependency-upgrades): an inverted-assertion probe for test-matcher and test-setup majors
- KC-16 [covered kit#38] 2026-12-03 (kit-ci:dependency-upgrades, kit-ci:watch-pr-ci): wait for a Dependabot rebase's new head, then CI on it (the gh hint part declined: undocumented and not reproducible)
- KC-17 [covered kit#38] 2026-12-03 (kit-ci:dependency-upgrades): a "which test tiers can see this bump" step in triage
- KC-18 [covered kit#38] 2026-12-03 (kit-browser:browser-check): a no-browser-tools fallback: curl the modules, read the dev log, say no visual check was done
- KC-19 [covered kit#38] 2026-12-04 (kit-testing:review-tests): test store no-ops with a subscribe spy, not by comparing state
- KC-20 [covered kit#38] 2026-12-04 (kit-testing:review-tests, and any skill with shell loops): use arrays or inline paths in repeat loops: zsh doesn't split an unquoted $VAR
- KC-21 [covered kit#39] 2026-12-04 (kit-testing:review-tests): mutate.sh writes summary.tsv beside its Markdown table
- KC-22 [covered kit#38] 2026-12-04 (kit-dev:work-step, kit-ci:watch-pr-ci): "no checks reported" right after a push usually means the run hasn't registered; find it by SHA
- KC-1 [covered kit#38] 2026-12-04 (kit-testing:review-tests): quick mode adds untracked files to the diff it reviews
- KC-2 [covered kit#38] 2026-12-04 (kit-browser:browser-check, kit-dev:project-profile): suggest a pinned, project-scoped Playwright MCP server; project-profile reads .mcp.json
- KC-3 [covered kit#38] 2026-12-04 (kit-browser:browser-check): check canvas UIs by scene-graph numbers as well as screenshots; screenshot filenames land in the workspace root
- KC-23 [deferred] 2026-12-04 (kit-testing:review-tests, kit-testing:playwright-e2e; revisit at section 10 step 8, whose part 8(a) now schedules the local canvas e2e skill): two e2e ideas the owner raised, to settle once this repo has real Playwright specs. - (a) An e2e-focused review: `review-tests` already covers e2e hygiene (its quick checklist's e2e section, mutation, flakiness) and `kit-agents:coverage-assessor` maps requirements to tests. The likely gap is a step that maps a feature's **user flows** to specs and lists the flows with no spec. - (b) A "write e2e for a new feature" skill: `playwright-e2e` covers how to write specs, and `work-step` step 4 sends page-level behavior to e2e. The likely gap is *choosing* the flows (which acceptance criteria need e2e and which unit tests already cover). Decide at step 8 whether each is a new skill or a section in the existing one. Separately, this repo will need a local **canvas e2e** skill: Konva shapes aren't in the accessibility tree, and step 7 already requires an export-matches-screen pixel check. Write it once step 8 shows what works. Evidence: the owner's request on 2026-12-04, during step 5(a) (#17).
- KC-10 [covered kit#38] 2026-12-04 (kit-dev:work-step): read a library's installed source before a fix depends on how it behaves
- KC-11 [covered kit#38] 2026-12-04 (kit-dev:work-step): the interaction model is a product decision: confirm it against the user's reference app
- KC-12 [covered kit#38] 2026-12-04 (kit-dev:work-step, kit-testing:review-tests): a new test that passes before its code exists gets a mutation, including tests added in review fixes
- KC-4 [covered kit#39] 2026-12-04 (kit-testing:review-tests): mutate.sh's 5th spec field picks the Nth match; mutate a condition, not a line an else needs
- KC-5 [covered kit#38] 2026-12-04 (kit-browser:browser-check): hand the visual check to the user as a numbered checklist with the dev server running
- KC-6 [covered kit#38] 2026-12-04 (new, or kit-dev:work-step): record the interaction conventions chosen in the conventions skill (or CLAUDE.md)
- KC-7 [covered kit#38] 2026-12-04 (kit-browser:browser-check): on a locator timeout, snapshot before retrying: the page may have fallen back to about:blank
- KC-8 [covered kit#38] 2026-12-04 (kit-browser:browser-check): with no Playwright CLI, the MCP run-code tool is the sequence path
- KC-9 [open] 2026-12-05 (kit-browser:browser-check, kit-dev:wrap-up): a browser MCP server's headed browser stays open after the check, until the session ends. Close it (`browser_close`) when the check is finished; a later call opens a new one. Leave the server process alone: the client starts stdio servers per session and stops them at exit. At wrap-up, also look for MCP server processes left over from crashed sessions: only those whose parent client process is gone. Never kill one whose parent is a live session (this one or another), since that breaks its tools. Evidence: after step 6 (#21), the Playwright MCP Chrome (`--isolated`, headed) had been open about 22 hours; `browser_close` ended it, and the server (PIDs under this session's `claude` process) was left to exit with the session.
- KC-24 [open] 2026-12-07 (kit-dev:work-step, kit-agents:delegate): a claim about how a browser treats an input ("a file like X decodes as Y") is a hypothesis until it's probed in the browser, even when the plan or an earlier review states it. Probe it before the fix, its test fixture and the docs are written around it. Evidence: the plan (from step 3's review) and two audit reports said an SVG with no intrinsic size loads as 0x0; a one-line `new Image()` probe in Chrome gave 300x150, and only `width="0"` or `height="0"` gave a zero size. The guard was right, but its comment, the test fixture and three plan lines had to be rewritten after the browser check.
- KC-25 [open] 2026-12-07 (kit-testing:review-tests): a test that leaves an async callback pending (a file read, a timer) can write into module-level test state after the next test's setup has reset it. Before a test ends, wait for what it started; and repeat a new async test file a dozen times before trusting one green run. Evidence: a held image load from one `ImageSlot` test landed in the next test's list on the first full run and not on the second; waiting for it fixed it (0 failures in 15 runs).
- KC-26 [open] 2026-12-07 (kit-dev:work-step): after review fixes that add behavior (not only corrections), run `/code-review` again on the new commits before the PR. Evidence: a second review of two commits added after the first review (a window-level paste and new lint rules) found three real defects the first could not have seen: a slot left as the paste target after the file picker, two quick pastes landing in one slot, and a lint pattern that missed sibling-workspace imports.
- KC-27 [open] 2026-12-07 (new: kit-testing:e2e-review): a review for Playwright changes that `/code-review` and `review-tests` don't do: a greppable checklist (discouraged waits, non-retrying assertions on page state, gestures that start with a raw `page.mouse` call, `.first()`/`.nth()`, locators in specs, narrowed a11y scans), then run (once, `--repeat-each 10`, `CI=1`, `--workers 1 --shuffle`), then a mutation per new spec, then a map of user flows to specs. Local skill: `.claude/skills/e2e-review/`. Its repo-specific parts are the paths and the canvas section; the rest is general. This is KC-23(a), now written. Evidence: run on its own suite the day it was written, the checklist found a race the suite's 180 green runs hadn't (specs read the display scale straight after the canvas appeared, before the app had published it), and the mutation step found a spec that passed with the feature it named removed.
- KC-28 [open] 2026-12-07 (new: kit-testing, or a section of kit-testing:playwright-e2e): testing a surface that isn't in the accessibility tree (a canvas, WebGL, a game). The pattern: a plain-data, typed, unit-tested state reader exposed only in a test build (a build mode and a committed env file, compared against a literal so the bundler drops it, built to its own output directory, with a grep proving it's absent from the real build); helpers that take the app's own coordinates and convert to screen; the first contact through a locator action with `position` (which waits) and only then raw mouse calls; assertions within one screen pixel; a "settled" wait before the first coordinate is computed. Local skill: `.claude/skills/canvas-e2e/`. This is the "canvas e2e" skill KC-23 anticipated. Evidence: step 8 of this repo; 18 specs, 180/180 on a tenfold repeat.
- KC-29 [open] 2026-12-07 (kit-testing:playwright-e2e, kit-ci:ci-github-actions): additions from the Playwright 1.65 docs, each checked against the installed version: `failOnFlakyTests` in CI (the skill says a flaky test is a bug; this makes the run fail); `workers: 1` in CI is the documented recommendation; `locator.drop({ files })` (1.60) replaces hand-built `DataTransfer` drops; `page.mouse` and `page.keyboard` perform no actionability checks, so start a coordinate gesture with `locator.hover({ position })`; `toPass()` has a default timeout of 0 and ignores the expect timeout; `--shuffle` (1.64) finds order dependence; since 1.62 the headless clipboard is isolated from the machine's; since 1.65 a class field initialiser that uses a constructor parameter property breaks (assign in the constructor); screenshot baselines are named per platform, so ones made on macOS don't exist for a Linux CI. Evidence: a `kit-agents:docs-researcher` report on 2026-12-07 with quotes and URLs; `locator.drop`, `failOnFlakyTests`, `locator.waitForFunction` and `--shuffle` then used in this repo's suite.
- KC-30 [open] 2026-12-07 (kit-testing:review-tests, kit-testing:playwright-e2e): check that a test's input can show the change it's about. A fixture where the two things being compared are identical (same-sized images, equal values, one item) makes every code path give the same result, so the test passes with the feature removed. Evidence: an e2e spec "a shape stays on its image when the mode changes" used two images of the same size; every layout mode placed them identically, and it passed with the layout sync deleted. Using images of different sizes made it fail as it should.
- KC-31 [open] 2026-12-07 (kit-testing:playwright-e2e): type-check e2e code against the app's own types (a tsconfig project for the e2e directory that imports types from the app's source). Evidence: the first specs asserted an annotation `kind` of `'rectangle'`; the model's value is `'rect'`, and the type-check failed before any browser ran. A hand-copied type, or untyped `evaluate` results, would have produced a confusing runtime failure instead.
