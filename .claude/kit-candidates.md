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
- KC-35 [covered kit#74] 2026-12-10 (kit-testing:playwright-e2e, its non-dom-surfaces.md): Open the page once per color scheme for a canvas or export check: kit-testing:playwright-e2e non-dom-surfaces.md
- KC-36 [covered kit#74] 2026-12-10 (kit-testing:review-tests, kit-dev:work-step): Don't run mutations in a tree a review reads: kit-testing:review-tests mutation.md, kit-dev:work-step step 5
- KC-37 [covered kit#74] 2026-12-10 (kit-browser:browser-check): Check controls in combined states by computed style: kit-browser:browser-check
- KC-38 [covered kit#74] 2026-12-10 (kit-testing:playwright-e2e): Electron with Playwright (sandbox, menus, dialogs, blocked navigation): kit-testing:playwright-e2e cases-and-traps.md
- KC-39 [covered kit#74] 2026-12-10 (kit-testing:review-tests): A test that something is blocked asserts what blocked it: kit-testing:review-tests section 1
- KC-40 [covered kit#74] 2026-12-12 (kit-testing:review-tests, kit-dev:work-step): No mutations while a baseline reads the tree: kit-testing:review-tests mutation.md
- KC-41 [covered kit#74] 2026-12-12 (new: kit-testing:redaction-tests): Redaction tests: idempotence, every sample in every field: kit-testing:review-tests untrusted-input.md
- KC-42 [covered kit#74] 2026-12-12 (kit-agents:docs-researcher): Build detectors on a documented prefix with a wide length range, and cite sources: kit-testing:review-tests untrusted-input.md
- KC-43 [covered kit#74] 2026-12-12 (new: kit-testing:redaction-tests, with KC-41): Size hostile-input timing tests to several times the limit: kit-testing:review-tests untrusted-input.md
- KC-44 [covered kit#74] 2026-12-12 (kit-dev:work-step, kit-agents:delegate): An audit's fixes go on the audited PR's branch: kit-dev:work-step step 1
- KC-45 [covered kit#74] 2026-12-12 (kit-dev:work-step): Each commit of a split change passes alone (rebase --exec): kit-dev:work-step commits.md
- KC-46 [covered kit#74] 2026-12-12 (new: kit-testing:redaction-tests, with KC-41): A run-time registry, not just a type, keeps unredacted data from exporters: kit-testing:review-tests untrusted-input.md
- KC-47 [covered kit#74] 2026-12-12 (kit-testing:review-tests, section 4): Run a repeat loop's command once before looping: kit-testing:review-tests section 4
- KC-48 [covered kit#74] 2026-12-12 (new: kit-testing:redaction-tests, with KC-43; kit-dev:work-step): Every function taking untrusted text gets the long-input table: kit-testing:review-tests untrusted-input.md
- KC-49 [covered kit#74] 2026-12-12 (kit-testing:playwright-e2e): Remove special files a test makes in outputPath: kit-testing:playwright-e2e cases-and-traps.md
- KC-50 [covered kit#74] 2026-12-12 (kit-dev:work-step, phase-end audit): The phase-end audit greps for 'not yet' and 'today': kit-dev:work-step step 7
- KC-51 [covered kit#74] 2026-12-13 (kit-testing:review-tests, mutation.md): A command in a zsh variable isn't split; run a loop once first: kit-testing:review-tests mutation.md
- KC-52 [covered kit#74] 2026-12-13 (kit-testing:review-tests, mutation.md): Check the mutated code runs on the test's path: kit-testing:review-tests mutation.md
- KC-53 [covered kit#74] 2026-12-13 (kit-browser:browser-check, kit-testing:playwright-e2e): Measure panels at the narrow viewport: kit-browser:browser-check, kit-testing:playwright-e2e cases-and-traps.md
- KC-54 [covered kit#74] 2026-12-13 (kit-dev:work-step): Run each action from every view that offers it: kit-testing:playwright-e2e cases-and-traps.md
- KC-55 [covered kit#74] 2026-12-13 (kit-browser:browser-check, kit-testing:playwright-e2e): A fieldset is named only by a direct-child legend: kit-testing:playwright-e2e cases-and-traps.md
- KC-56 [covered kit#74] 2026-12-13 (kit-testing:playwright-e2e): devices['Desktop Chrome'] sends a Windows user agent: kit-testing:playwright-e2e cases-and-traps.md
- KC-57 [covered kit#75] 2026-12-13 (new: kit-dev:audit-pr): a skill for auditing a PR or branch another agent wrote, used on every repo the owner works in, so it holds no repo facts (those go in a new **Audit** section of the profile: gates, the lenses the repo has added, its probes, where the report goes). It fixes what was improvised each time: read the whole diff before the author's review notes; a fixed list of lenses aimed at what the author's review misses (paths no test takes, state that outlives its screen, awaits, seams between modules, platform claims, no-ops, untrusted text, the tests through kit-testing:review-tests, docs made false); a finding counts only once reproduced; fixes test-first on the audited branch (KC-44); a report in one form (fixed, checked and held, not fixed, not confirmed, not checked) posted on the PR so the next audit starts from it; and each finding feeds a trap or a new lens back. Local skill: .claude/skills/audit-pr/. Evidence: feature/report-ui, the audit of PR #39 loaded kit-agents:delegate for want of anything nearer, skimmed the tests and skipped both e2e suites without a rule that said to report it
- KC-58 [covered kit#75] 2026-12-13 (kit-dev:project-profile, with KC-57): the profile template gains an **Audit** section (gates, repo lenses each with the finding behind it, probes, where the report is posted), and the skill fills it in when a repo is set up. Evidence: feature/report-ui, .claude/project-profile.md → Audit
- KC-59 [covered kit#74] 2026-12-13 (kit-browser:browser-check): Check a native-shell path by faking the bridge object: kit-browser:browser-check
- KC-60 [covered kit#74] 2026-12-13 (kit-dev:work-step, with KC-54): Decide and test what a view change clears: kit-testing:playwright-e2e cases-and-traps.md
- KC-61 [declined] 2026-12-14 (new: kit-dev:native-bridge-call): adding a call from a sandboxed page to its native shell (Electron's preload and main process, and the same shape in Tauri) is one procedure each time: a narrow call named for its need with plain data across, a rule module the main process calls that refuses bad arguments before any dialog (paths, hidden names, case-only duplicates, wrong types), one dialog at a time, no silent overwrite, tracked writes so quitting waits, then the wiring in a fixed order (type, channel, preload, handler with a caller check, the test fake), a browser fallback, and an e2e through the real shell with the native dialog answered by a stub, proven by mutating the handler. Local skill: .claude/skills/desktop-bridge/. Evidence: feature/report-redactions-export, the fourth such call (saveReport) touched seven files that had to agree
- KC-62 [covered kit#83] 2026-12-14 (kit-testing:playwright-e2e, cases-and-traps.md): Prove a save in a new tab, not a reload: kit-testing playwright-e2e cases-and-traps.md
- KC-63 [covered kit#83] 2026-12-14 (kit-testing:review-tests, untrusted-input.md): Feed an export a secret in image metadata and scan the bytes: review-tests untrusted-input.md
- KC-64 [covered kit#83] 2026-12-14 (kit-testing:review-tests, quick-checklist.md): A sorted expected list holding an asymmetric matcher: review-tests quick checklist
- KC-65 [covered kit#86] 2026-12-14 (kit-dev:work-step, step 1): work-step step 1: propose several items as one PR
- KC-66 [covered kit#83] 2026-12-14 (kit-testing:review-tests, untrusted-input.md): Test redaction with each secret encoded too: review-tests untrusted-input.md
- KC-67 [covered kit#87] 2026-12-14 (kit-browser:browser-check, kit-testing:playwright-e2e): Measure a list's height before and after a row changes state: kit-browser browser-check section 2
- KC-68 [covered kit#83] 2026-12-14 (kit-browser:browser-check, kit-testing:playwright-e2e): A hidden element can make an app-shell page scroll: playwright-e2e cases-and-traps.md
- KC-69 [covered kit#86] 2026-12-15 (kit-dev:audit-pr, section 3, and kit-testing:review-tests, quick-checklist.md): audit-pr lenses.md: a control that replaces itself when pressed
- KC-70 [covered kit#83] 2026-12-15 (kit-testing:review-tests, untrusted-input.md): Structured text masked as plain text stops parsing: review-tests untrusted-input.md
- KC-71 [covered kit#83] 2026-12-15 (kit-testing:playwright-debug, step 4, and kit-testing:playwright-e2e, Assertions and waiting): "Nothing is shown" passes at once; time the app's path before blaming CI: playwright-e2e cases-and-traps.md, playwright-debug step 4
- KC-72 [covered kit#83] 2026-12-15 (kit-testing:review-tests, mutation.md, and kit-testing:playwright-e2e, "An accessibility scan"): axe returns a 1:1 contrast as incomplete: review-tests mutation.md
- KC-73 [covered kit#83] 2026-12-15 (kit-testing:review-tests, mutation.md): A kill counts only when its own test fails for its reason: review-tests mutation.md
- KC-74 [declined] 2026-12-15 (kit-testing:review-tests, quick-checklist.md): a React effect written as `useEffect(() => api.call(x), [x])` takes whatever the call returns for its cleanup. It works while the call returns nothing, and the page goes blank ("destroy is not a function") the day a fake, a wrapper or a new version returns a value. Write the body in braces when the call isn't yours. Evidence: a faked desktop bridge whose method returned `Array.push`'s number blanked the app in a browser check; the unit fake (`vi.fn()`) returned undefined, so every test passed.
- KC-75 [covered kit#86] 2026-12-15 (kit-dev:work-step, step 2): run-locally Shell traps: zsh word splitting
- KC-76 [open] 2026-12-23 (kit-testing:review-tests): test a parser of another tool's output with files that tool really wrote, from a small run made to hit its odd cases (a retry, an expected failure, an unnamed group, a shared helper, two failures in one attempt), and when the tool writes the same run in two formats, assert that both parse to the same tests. Hand-written samples repeat the author's guess at the format. Evidence: Triage's parsers (Phase 3, step 12(a)): 54 tests and 24 killed mutations passed while an unnamed describe, a helper's tests and a second soft failure were all misread; the two-format comparison caught the first two once the run included them
- KC-77 [open] 2026-12-26 (kit-dev:audit-pr, lenses.md, "Code that validates or parses input"): for a parser of another tool's output, produce the input again with the tool's environment switches on, colors first (`FORCE_COLOR=1`): a file from one quiet run hides what the tool writes in CI or a terminal. Evidence: Triage's Playwright JSON parser (#43) passed 89 tests on real fixtures and three review rounds, while a `FORCE_COLOR=1` run of the same tests wrapped the code frame and stack in color codes, and every error after an attempt's first lost its stack
