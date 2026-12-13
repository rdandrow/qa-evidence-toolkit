# Kit candidates

<!--
General lessons from this repo that could improve the shared kit skills. The
work-step and wrap-up skills add them; the kit's harvest step reads them, brings each one into the
kit without project names, and reports the new status of each line it decided.
They live here, not in the project profile, so the skills that read the profile
don't read this list too.

Format, one lesson per entry:
  - KC-<n> [<status>] YYYY-MM-DD (<target>): <lesson>. Evidence: <commit/PR/what happened>
An entry that runs longer goes on over lines indented under it (a second paragraph
too, after a blank line, indented the same); an unindented line is read as a
malformed entry of its own. Two lessons are two entries, even from one incident:
an entry has one status, and the kit may take one lesson and decline the other.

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
- KC-23 [covered kit#58] 2026-12-04 (kit-testing:review-tests, kit-testing:playwright-e2e; revisit at section 10 step 8, whose part 8(a) now schedules the local canvas e2e skill): an e2e review file, canvas-surface guidance, and a section on which flows get a spec (kit-testing:review-tests, playwright-e2e)
- KC-10 [covered kit#38] 2026-12-04 (kit-dev:work-step): read a library's installed source before a fix depends on how it behaves
- KC-11 [covered kit#38] 2026-12-04 (kit-dev:work-step): the interaction model is a product decision: confirm it against the user's reference app
- KC-12 [covered kit#38] 2026-12-04 (kit-dev:work-step, kit-testing:review-tests): a new test that passes before its code exists gets a mutation, including tests added in review fixes
- KC-4 [covered kit#39] 2026-12-04 (kit-testing:review-tests): mutate.sh's 5th spec field picks the Nth match; mutate a condition, not a line an else needs
- KC-5 [covered kit#38] 2026-12-04 (kit-browser:browser-check): hand the visual check to the user as a numbered checklist with the dev server running
- KC-6 [covered kit#38] 2026-12-04 (new, or kit-dev:work-step): record the interaction conventions chosen in the conventions skill (or CLAUDE.md)
- KC-7 [covered kit#38] 2026-12-04 (kit-browser:browser-check): on a locator timeout, snapshot before retrying: the page may have fallen back to about:blank
- KC-8 [covered kit#38] 2026-12-04 (kit-browser:browser-check): with no Playwright CLI, the MCP run-code tool is the sequence path
- KC-9 [covered kit#57] 2026-12-05 (kit-browser:browser-check, kit-dev:wrap-up): close the browser a browser MCP server opened when the check is finished (kit-browser:browser-check); the leftover-server-process part was declined
- KC-24 [covered kit#57] 2026-12-07 (kit-dev:work-step, kit-agents:delegate): probe a claim about how a platform treats an input before coding to it (kit-agents:delegate, kit-dev:work-step)
- KC-25 [covered kit#57] 2026-12-07 (kit-testing:review-tests): a test that leaves something it started pending can write into the next test's state (kit-testing:review-tests)
- KC-26 [covered kit#57] 2026-12-07 (kit-dev:work-step): run /code-review again when review fixes add behavior (kit-dev:work-step)
- KC-27 [covered kit#58] 2026-12-07 (new: kit-testing:e2e-review): an e2e review file that kit-testing:review-tests reads for Playwright specs (local skill: .claude/skills/e2e-review/)
- KC-28 [covered kit#58] 2026-12-07 (new: kit-testing, or a section of kit-testing:playwright-e2e): guidance for e2e on a surface outside the accessibility tree, next to kit-testing:playwright-e2e (local skill: .claude/skills/canvas-e2e/)
- KC-29 [covered kit#57] 2026-12-07 (kit-testing:playwright-e2e, kit-ci:ci-github-actions): Playwright additions: failOnFlakyTests and one worker in CI, toPass timeout, gestures start with a locator action, locator.drop, the isolated clipboard, per-platform baselines, --shuffle (kit-testing:playwright-e2e, review-tests)
- KC-30 [covered kit#57] 2026-12-07 (kit-testing:review-tests, kit-testing:playwright-e2e): pick test input that can show the change it's about (kit-testing:playwright-e2e, review-tests)
- KC-31 [covered kit#57] 2026-12-07 (kit-testing:playwright-e2e): type-check e2e code against the app's own types (kit-testing:playwright-e2e)
- KC-32 [covered kit#62] 2026-12-08 (kit-testing:playwright-e2e, kit-testing:playwright-debug): Home and End don't move a text field's caret in Firefox or WebKit on macOS: use fill, or selectText() then ArrowRight
- KC-33 [covered kit#62] 2026-12-08 (kit-dev:work-step): run the profile's baseline and read each gate's result before committing; never chain the commit onto a gate run
- KC-34 [covered kit#62] 2026-12-08 (kit-testing:playwright-e2e, kit-browser:browser-check): check that a font weight loaded by its loaded faces, not document.fonts.check() or load()
- KC-35 [open] 2026-12-10 (kit-testing:playwright-e2e, its non-dom-surfaces.md): to check that a canvas or an export is the same in both color schemes, open the page in each one; emulateMedia under a canvas that's already drawn changes nothing, so the test can't fail. Evidence: feature/ui-polish, the dark export spec survived a themed-background mutation until it reopened the page
- KC-36 [open] 2026-12-10 (kit-testing:review-tests, kit-dev:work-step): when /code-review runs in the background, run mutations in a separate worktree (with its own install), because a mutated source is what the reviewer would read. Evidence: feature/ui-polish, 63 mutations run beside two reviews
- KC-37 [open] 2026-12-10 (kit-browser:browser-check): after a style change, look at each control in combined states (selected and hovered, open and hovered), by computed style as well as a screenshot: narrowing a hover rule with Tailwind `not-*` variants raises its specificity above the pressed state's. Evidence: feature/ui-polish, the selected tool's white icon vanished on hover; no screenshot had the pointer on it
- KC-38 [open] 2026-12-10 (kit-testing:playwright-e2e): testing an Electron app with Playwright: set `chromiumSandbox: true` (it's off by default), click menu items through `electronApp.evaluate` (key presses never reach a macOS menu), stub `dialog.*` the same way, and check a blocked navigation from the main process (`will-navigate`'s `defaultPrevented`), since Playwright waits for it to finish. Evidence: feature/electron-shell
- KC-39 [open] 2026-12-10 (kit-testing:review-tests): a test that something is blocked should assert what blocked it: a request to another site fails under cross-origin rules too, so "the request failed" passed with the content security policy removed until the test read `securitypolicyviolation`. Evidence: feature/electron-shell
- KC-40 [open] 2026-12-12 (kit-testing:review-tests, kit-dev:work-step): KC-36 applies to the baseline as well as to /code-review: never run mutations while a baseline runs on the same working tree, or the gates may test a mutated file. Stop it and run it again after the restores. Evidence: feature/redaction-engine, the step 10 baseline was rerun for this reason
- KC-41 [open] 2026-12-12 (new: kit-testing:redaction-tests): when testing a redaction or masking function, check that redacting twice gives the same result, on every sample and on all of them in one document. It finds rules that match what the first pass left next to a placeholder: `Authorization: Basic ` before a placeholder made the scheme word the "secret". Also test with long hostile input (every quantifier bounded, token rules anchored with a lookbehind on their own characters). Evidence: feature/redaction-engine, packages/core/src/redaction
- KC-42 [open] 2026-12-12 (kit-agents:docs-researcher): vendor docs for secret formats give the prefix and rarely the length or alphabet, and those change (GitHub's `ghs_` grew to about 520 characters in 2026): build detectors on the documented prefix with a wide length range, not on gitleaks' fixed lengths, and say which source each claim came from. Evidence: feature/redaction-engine, the step 10 docs research
- KC-43 [open] 2026-12-12 (new: kit-testing:redaction-tests, with KC-41): a wall-clock limit on hostile input only catches a slow pattern if the input is long enough: a quadratic rule took about 0.9 s at 100,000 characters against a 1 s limit, so the test passed with the guard removed until the input was four times as long. Size each case so the broken pattern takes several times the limit, and prove it with a mutation. Also give a rule that can start again inside its own body an input where each start fails (`ghp_-.` repeated, not `ghp_.`): the first hostile case succeeded on its first attempt and hid a 37 s run. Evidence: feature/redaction-engine, the audit fixes
- KC-44 [open] 2026-12-12 (kit-dev:work-step, kit-agents:delegate): when the task is an audit of a specific PR or branch, put the fixes on that branch and its existing PR, not on a stacked branch with a second PR: work-step's "if it depends on an unmerged branch, branch from that one" reads as an instruction to stack, and the owner corrected it. Evidence: feature/redaction-engine, PR #36
- KC-45 [open] 2026-12-12 (kit-dev:work-step): when one change is split into several commits, a shared barrel file (`index.ts` re-exporting each new module) has to be split with them, or an earlier commit's tests import names that only a later commit exports. Check each commit on its own (`git stash --keep-index -u`, run the tests, `git stash pop`) before pushing. Evidence: feature/report-core, the redactFinding commit was redone after its tests failed alone
- KC-46 [open] 2026-12-12 (new: kit-testing:redaction-tests, with KC-41): a "nothing unredacted can reach an exporter" rule needs more than a branded type, which a cast or a spread copy gets past: have the redaction step register what it returns (a `WeakSet`) and freeze it to every depth, have each exporter check the registry at run time, and build the result from the validator's copy so unknown keys can't ride along into a JSON export. Test the copy, the JSON round trip and a cast, plus a table that puts every secret sample in every field and searches every output (file names too). Evidence: feature/report-core, packages/core/src/export
- KC-47 [open] 2026-12-12 (kit-testing:review-tests, section 4): in a Vitest workspace, a file filter outside the `--project` named (`--project core apps/desktop/...`) finds no test files and exits 1, so a repeat loop that discards output reports "0/10 green" on passing tests. Run the loop's command once with its output before looping, and check that the count it prints is the one expected. Evidence: feature/report-core, the flakiness check
- KC-48 [open] 2026-12-12 (new: kit-testing:redaction-tests, with KC-43; kit-dev:work-step): the hostile-input timing tests went on the redaction rules but not on the exporter that formats the same untrusted text, and CodeQL's "polynomial regular expression" alert found the gap after the push: `[-. ]+$` and `\s*[\r\n]+\s*` took 3 to 4 s on 100,000 spaces. Give every function that takes untrusted text the long-input table, and prefer split or index loops to trimming patterns that can start at every position. Evidence: feature/report-core, PR #37's CodeQL check
- KC-49 [open] 2026-12-12 (kit-testing:playwright-e2e): anything special a test makes in `testInfo.outputPath()` (a named pipe from `mkfifo`, a socket) stays there after the test, and CI's upload of `test-results/` then warns about it. Remove it in a `finally` at the end of the test, so a failure cleans up too, and check with `find test-results -type p` after a run. Evidence: chore/phase-1-loose-ends, e2e-desktop/shell.spec.ts
- KC-50 [open] 2026-12-12 (kit-dev:work-step, phase-end audit): a phase-end docs audit found stale claims in sentences no diff had touched, mostly "not yet" and "today" lines that later steps made false ("Playwright: not added yet", "no `.env` today", "no inline suppressions"). When a step adds something, grep the docs for "not yet", "today" and "no ... yet" near its name, not only for names the diff changes. Evidence: chore/phase-1-loose-ends, 13 stale claims across the handoff, compare spec and profile
- KC-51 [open] 2026-12-13 (kit-testing:review-tests, mutation.md): under zsh, a command kept in a plain variable (`V="npx vitest run"; $V file`) isn't split into words, so every mutation run fails with "command not found", and a script that filters the output for pass/fail counts shows nothing, which reads like an empty result rather than an error. Keep commands in an array (`V=(npx vitest run)`; `"${V[@]}"`), print one run's full tail before trusting a filtered loop, and prefer the kit's `mutate.sh` to a hand-rolled script. Evidence: feature/report-ui, 11 mutations reported nothing until the command was run by hand
- KC-52 [open] 2026-12-13 (kit-testing:review-tests, mutation.md): before calling a test vacuous, check that the mutated code runs on the path the test takes: a desktop test of "the menu's Undo reaches a text field" survived a mutation of the view's `onUndo`, because in a text field Undo goes to the field's own history and never calls it. Mutating the listener's registration instead failed the test. Evidence: feature/report-ui, e2e-desktop shell.spec.ts
- KC-53 [open] 2026-12-13 (kit-browser:browser-check, kit-testing:playwright-e2e): a responsive layout can break only at the narrow width: sizing meant for side-by-side columns (`min-h-0 flex-1 overflow-auto`) collapsed a stacked panel to one line, with every test green and the wide screenshot fine. At each profile viewport, measure the panels that must show their content (`scrollHeight <= clientHeight`), and keep a spec at the narrow viewport; its mutation had to restore every class involved before it failed. Evidence: feature/report-ui, the Report preview at 900x700
- KC-54 [open] 2026-12-13 (kit-dev:work-step): when views are switched by unmounting them, whatever a hidden view registers (a menu listener, a drawing surface other code reads, paste handlers) goes with it. List each action that can be reached from more than one view (a button, a menu item, a shortcut) and check it from each one: a "start from the comparison" button on the second view found no canvas to draw from, and only an e2e run from that view showed it. Evidence: feature/report-ui, Report's empty state
- KC-55 [open] 2026-12-13 (kit-browser:browser-check, kit-testing:playwright-e2e): a `<fieldset>` is named by its `<legend>` only when the legend is its first child; wrapped in a `div` for layout it names nothing, and axe doesn't report an unnamed fieldset. Find groups by `getByRole('group', { name })` in component or e2e tests, and to put an action beside the title use `aria-labelledby` on a heading row instead. Evidence: feature/report-ui, every group in the Report form was unnamed until a component test looked for one
- KC-56 [open] 2026-12-13 (kit-testing:playwright-e2e): Playwright's `devices['Desktop Chrome']` sends a Windows user agent on every OS (and matching client hints), so anything the app derives from the user agent (an OS or browser field, platform shortcuts) reads Windows in specs on a Mac. Assert that such a value is present, or check it exactly in a run that uses the real one (an Electron test against `sw_vers`). Evidence: feature/report-ui, the environment auto-fill specs
