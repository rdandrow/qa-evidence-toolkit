---
name: e2e-review
description: Audit Playwright end-to-end test changes the way /code-review audits code - races and missing waits, weak locators, assertions that can't fail, shared state, canvas-coordinate mistakes, config and CI drift, and user flows with no spec. Use after adding or changing anything in apps/desktop/e2e, playwright.config.ts, store/testState.ts, or a test id or accessible name specs rely on; before the PR on any branch that touches them; when asked to "review the e2e tests", "audit the Playwright tests" or "check the specs"; and for a periodic audit of the whole suite.
---

`/code-review` reads the diff for bugs, and `kit-testing:review-tests` asks whether tests
would catch a regression. Neither knows what makes a **browser** test unreliable or
hollow: an action that didn't wait, a locator that matches two things next month, a
spec that passes against a page that did nothing. This review is for those. Run it
**after** `/code-review` and alongside `review-tests`; it doesn't replace either.

It has three parts: read (1), run (2 and 3), map (4). Reading alone is a quick pass
before a commit. Before a PR, do all of it: a spec's ability to fail can't be read off
the diff.

Facts: `.claude/project-profile.md` → **Test → E2E**. Conventions being checked:
`kit-testing:playwright-e2e` and the local `canvas-e2e` skill. The citations below are to
playwright.dev for 1.65, the version this was written against.

## 0. Scope

```sh
git fetch origin
git diff --stat origin/main...HEAD -- apps/desktop/e2e apps/desktop/playwright.config.ts \
  apps/desktop/src/store/testState.ts apps/desktop/.env.e2e .github/workflows
git diff origin/main...HEAD --name-only -- apps/desktop/src   # app changes that may need a spec
```

For a whole-suite audit, review every file under `apps/desktop/e2e` instead of the diff.
Read each changed spec in full, not only its changed lines: a new test can break the
isolation of the one above it.

## 1. Read: the checklist

Report every hit with file and line. Start with the greps, then read.

```sh
cd apps/desktop
grep -rnE "waitForTimeout|waitForNavigation|networkidle|waitForSelector|\.pause\(|force: true" e2e
grep -rnE "\.only\(|\.skip\(|\.fixme\(|describe\.serial|mode: 'serial'" e2e
grep -rnE 'page\.\$|\$\$\(|elementHandle|\.first\(\)|\.last\(\)|\.nth\(' e2e   # single quotes: "\$" would become an end-of-line anchor
grep -rnE "expect\(await [^)]*\.(isVisible|isEnabled|isChecked|count|getAttribute|textContent|innerText)\(" e2e
grep -rnE "page\.(locator|getBy|mouse|keyboard|evaluate)" e2e/*.spec.ts      # belongs in the page object
grep -rnE "window\.Konva|Konva\.stages" e2e                                  # read the test state instead
grep -rnE "exclude\(|disableRules\(" e2e                                     # a11y scan made narrower
grep -rnE "from '@playwright/test'" e2e/*.spec.ts                            # specs import ./fixtures
```

**Waiting and races**
- A hard wait or a discouraged wait (first grep). Documented: "Never wait for timeout in
  production. Tests that wait for time are inherently flaky."
- A **non-retrying assertion on page state**: `expect(await compare.state())` or
  `expect(await locator.someGetter())` straight after an action, with no poll before
  it. It passes when the machine is fast. The first read after any action is
  `expect.poll` or a web-first assertion; a second read for details is fine.
- A gesture that **starts with a raw `page.mouse` call**. `page.mouse.*` and
  `page.keyboard.*` perform no actionability checks. The first contact with the canvas
  must be a locator action (`hover`, `click`, `dblclick` with `position`).
- `toPass()` with no timeout: its default timeout is 0 and it ignores the `expect`
  timeout (documented). Prefer `expect.poll`.
- A missing `await` on a Playwright call or on `expect(locator)`. The type-check doesn't
  catch a floating promise here, so read for it.
- An event waited for **after** the action that fires it (`waitForEvent('download')`,
  `'filechooser'`): start waiting first, without `await`, then act.

**Locators**
- Anything but role, label, text or alt text needs a reason; a test id needs the
  `data-testid` in the component; CSS needs a comment. No utility class names, no XPath.
- `.first()`, `.last()`, `.nth()`: documented as "not recommended because when your
  page changes" they select something else. Narrow by name or by chaining.
- A name that is a substring of another (`Choose file` and `Choose file for Expected`)
  without `exact: true`.
- A page-wide `alert`, `status` or `img` locator: scope it to its slot or region.
- A locator, `evaluate`, `mouse` or `keyboard` call in a spec file: it belongs in
  `ComparePage`.

**Assertions**
- A test with no assertion on the thing its title names, or whose only assertion would
  hold on a page that did nothing (the canvas is visible; the count is unchanged).
- An exact comparison on a number that came through the mouse. Coordinates are within
  `screenPixels(state, n)`; counts, ids, kinds and text are exact.
- A tolerance wide enough to accept the bug (half the shape's size, or `toBeGreaterThan(0)`
  where a value is known).
- **A sample that can't show the change:** `pair` (two same-sized images) in a spec
  about layout, modes, or annotations following an image. Every mode lays `pair` out the
  same way.
- An `if`, `try` or early `return` in a test body, which can skip the assertion.
- Literals copied from the app (sizes, labels, kinds) instead of derived from
  `data/samples.ts`, the state, or the app's types.

**Isolation**
- State carried from one test to the next: a module-level variable, a `beforeAll` that
  sets up the page, serial mode (documented: "Using serial is not recommended").
- Clipboard: each test must write what it then pastes. Never rely on what an earlier
  test left there.
- A test that needs a particular window size or slot state it didn't set up itself.

**Canvas-specific**
- Reading Konva instead of the test state (grep above).
- Screen coordinates typed into a spec. Specs pass canvas coordinates to the helpers.
- A handle, text or image position hard-coded instead of computed from the state.
- A drag with no intermediate moves (`steps` removed), or one that never releases.
- A screenshot of the canvas taken without waiting for it to repaint
  (`compare.canvasPainted()`): Konva draws on the next animation frame.
- A change to `TestState` that renames or removes a field without the specs changing in
  the same commit, or a field added with no unit test in `testState.test.ts`.

**Config and CI** (when `playwright.config.ts`, `.env.e2e`, scripts or the workflow changed)
- `reuseExistingServer` must stay `false`; the server must be the built app, not `vite dev`.
- `forbidOnly`, `retries`, `failOnFlakyTests`, `workers: 1` and a trace mode all still
  set for CI. `trace: 'on'` is documented as "performance heavy": not in CI.
- `testMatch` still limits Playwright to `*.spec.ts`, and Vitest still excludes `e2e/`.
- The test-only reader is still switched by a literal comparison (`=== 'true'`) and
  still absent from the normal build (the grep in `canvas-e2e`).
- The CI job still installs the browser on each run (the docs advise against caching
  it), runs the repo's script, and uploads the report with `if: !cancelled()`.
- A new permission, a raised timeout, or a new retry count needs its reason in the PR.
  A longer timeout is rarely the fix for a slow assertion.

**Accessibility and pixels**
- The scan runs after an assertion that the state it means to scan is on screen.
- `exclude()` or `disableRules()` added to get green (grep above): fix the markup, or
  it's the owner's decision, named in the PR.
- A screenshot baseline committed from macOS for a suite that runs on Linux; a pixel
  tolerance with no measured reason; a pixel check before the font is pinned.

## 2. Run: once, repeated, and as CI runs it

```sh
npm run e2e                               # everything, from the repo root (flags after -- reach Playwright)
npm run e2e -- --repeat-each 10           # new and changed specs at least; the suite is quick
CI=1 npm run e2e                          # forbidOnly, retries, failOnFlakyTests, one worker
npm run e2e -- --workers 1 --shuffle      # order dependence (Playwright 1.64+)
```

- Read the counts. A run that finishes in a second or two with a build in it means the
  build or the server step didn't run.
- Any failure in the repeat is a finding, even one in a hundred. Diagnose it with
  `kit-testing:playwright-debug` (reproduce one test, read the trace). Never "fix" it
  with a wait, a retry or a looser assertion.
- "flaky" in a CI-mode run is a failure.

## 3. Run: can each new spec fail?

For every new or changed test, break the behavior its title names in the app and
confirm that test fails. `canvas-e2e` has a table of mutations that work; add to it.
Commit first, mutate, run, then `git checkout -- <file>`; batch mutations to different
behaviors into one run when each should fail a different test.

- A spec that still passes is **vacuous**: it's the most valuable finding this review
  produces. Fix the spec (often the sample or the assertion), then mutate again.
- A mutation that fails a different test than expected is worth a line: the titles may
  be misleading.
- If a behavior can't be broken without breaking the build, say so; don't count it as
  proven.

## 4. Map: flows with no spec

List the user flows the branch adds or changes, from the diff of `apps/desktop/src` and
the plan item's "done when", and name the spec that covers each. A flow is something a
person does and sees: "paste replaces the pressed slot", not "useSlotPaste runs".

- For each flow with no spec, decide: needs a spec (it crosses the browser, the canvas,
  or wiring in `main.tsx` or a Konva component that unit tests can't reach), or a unit
  test already covers it (logic in `src/lib` or a store, reached through a tested
  path). Say which, with the test's name.
- Check the other direction too: a spec whose flow no longer exists.
- For a wide map, `kit-agents:coverage-assessor` can do the reading (load
  `kit-agents:delegate` first, and verify what it reports).

## 5. Report

Findings first, most severe first, each with file and line, what happens, and the fix.
Then what was run. Put it in the PR under its own heading, starting from the PR's
current body.

```markdown
## E2E review (`e2e-review`)
- Scope: <files or "whole suite">, Playwright <version>
- Read: <n> findings (<list, or "none">)
- Run: <passed>/<total>; repeat-each 10: <passed>/<total>; CI mode: <result>; shuffle: <result>
- Can fail: <n> specs mutated, <n> failed as expected, <n> vacuous (fixed: <how>)
- Flows: <n> covered by specs, <n> by unit tests, <n> uncovered (<list>)
- Not checked: <what and why>
```

Severity: **blocker** (a spec that can't fail, a race, shared state, a focused test, the
gate loosened), **should fix** (a fragile locator, a copied literal, a missing flow),
**note** (naming, structure). Say plainly what wasn't run.

If the review turns up a rule that isn't in `canvas-e2e` or this file, add it there in
the same PR, with what happened.
