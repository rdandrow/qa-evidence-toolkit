# Project profile

<!--
Read by agent-skills-kit skills (kit-dev, kit-testing, kit-browser, kit-ci, kit-agents).
Facts about THIS repo only. The workflows live in the kit; Vite rules live in the
`vite-conventions` skill and the testing exceptions in CLAUDE.md.
This repo is public: no secrets or personal paths here.
-->

## Stack

npm-workspaces monorepo (`apps/*`, `packages/*`) for a suite of QA tools: Compare, Report,
and Triage. `apps/desktop` (`@qa-evidence-toolkit/desktop`) is the Compare UI: Vite 8,
React 19, TypeScript 7 (`~7.0.2`), Tailwind v4 (`@tailwindcss/vite`), Konva / `react-konva`,
and Zustand. `packages/core` (`@qa-evidence-toolkit/core`) is the shared evidence model
(`Finding` and `validateFinding`): source-only TypeScript with no build step, imported by
workspace name. Tests use Vitest 5 and Testing Library in jsdom. Lint is oxlint. Node comes
from `.nvmrc` (26). There's no backend, no auth, and no Electron shell yet. The Vite dev
server is the whole app.

## Run

- **Start:** `npm run dev` from the repo root, with the Bash tool's `run_in_background`.
  It delegates to the desktop workspace (`vite`) and stays in the foreground, so it
  needs to run in the background.
- **Ready check:** `curl --retry 60 --retry-delay 1 --retry-connrefused --max-time 5 --retry-max-time 120 -sf -o /dev/null -w '%{http_code}\n' http://localhost:5173/`
  It's one command, so strict permission settings don't block it the way they block a
  wait loop.
- **Port:** **5173**. If it's taken, Vite moves to 5174, 5175, and so on. The real URL is
  the `Local:` line in the log.
- **Status / stop:** stop the background task you started. That also stopped the `vite`
  child in testing (2026-11-29). `npm run dev` forks `vite`, so if **the port it
  actually used** (the log's `Local:` line, which may be 5174 or higher) is still bound
  afterwards, and you confirmed that port was free before starting, run
  `lsof -ti:<port> -sTCP:LISTEN | xargs -r kill`. Never kill a port you didn't start on.
- **Services:** n/a
- **Production build:** `npm run build`, which runs `tsc -b` and then each workspace's
  `build` (the desktop one is `tsc -b && vite build`), so every build path type-checks.
  Plain `vite build` alone doesn't.
- **Worktree setup:** nothing to generate. Install with `npm ci` from the worktree's
  root, and **never symlink `node_modules`** in: it holds the workspace links
  (`@qa-evidence-toolkit/* -> apps/*`, `packages/*`), so a worktree would import the main checkout's
  sources. There's no `.env` today. If a gitignored `.env*.local` appears (see
  `vite-conventions`), copy it from the main checkout first.
- **Quirks:** the first boot after a `package.json` change re-optimizes dependencies and
  logs an extra line before `VITE vX ready`. That's not a failure.

## Test

- **Baseline (all gates):** `npm run lint && npm run typecheck && npm run coverage && npm run build && npm run check:node-import`.
  These are CI's steps. CI runs the tests through `coverage`, so a coverage-provider
  problem fails here too. After switching branches or bumping dependencies, run
  `npm ci` first, as CI does.
- **Unit / one test:** `npm test` (`vitest run` across all workspaces, through the root
  `vitest.config.ts` `test.projects`). For one file, `npx vitest run apps/desktop/src/<path>`;
  for one workspace, see **Scoped runs**.
- **Scoped runs:** no task runner, so run each gate on its own, one command per gate
  (that's the "continue" behavior: the chained Baseline stops at the first failure).
  For one workspace:
  - tests: `npx vitest run --project <name>`, where `<name>` is the `test.name` in that
    workspace's Vitest config (not its npm name); the root config picks up projects
    by glob, so a new package is included automatically
  - lint: `npx oxlint <workspace dir>` (for example `packages/core`)
  - types: `npx tsc -b <workspace dir>` builds that project reference. `tsc -b` is
    incremental (build info under `node_modules/.tmp/`), so add `--force` when a
    green result must not come from an earlier run (new references, new packages)
  - build and the plain-Node import check: through the root scripts in **Baseline**
    (`check:node-import` exercises `@qa-evidence-toolkit/core`)

  Vitest's `--changed <ref>` exists, but on a branch with `packages/core` changes it
  reported "No changed files found" against `origin/main`, so check its output
  before relying on it for changed-only runs. Read counts with `NO_COLOR=1`.
- **E2E:** n/a, no Playwright suite yet. Rendering fidelity is checked by eye (Browser
  below).
- **Types / lint / format:** `npm run typecheck` (`tsc -b` over every project reference);
  `npm run lint` (oxlint, one `.oxlintrc.json` for the repo). There's no formatter
  script.
- **Generated code:** n/a
- **Mutation testing:** manual only (`kit-testing:review-tests`).
- **Test locations:** tests sit next to the code (`*.test.ts(x)`). Logic in
  `apps/desktop/src/lib`, `src/store`, and `packages/core` is fully unit-tested. The jsdom
  setup is in `apps/desktop/src/test/setup.ts`, and the desktop `vite.config.ts` is also its
  Vitest config. `packages/core` has its own `vitest.config.ts` (node environment). **Konva exception:** jsdom has no canvas backend, so a real `<Stage>`
  can't mount. Keep Konva components thin and mock them in parent tests (see
  CLAUDE.md). Don't add `canvas` / `@napi-rs/canvas`.
- **Coverage:** `npm run coverage` writes v8 coverage to `coverage/`. It's a guide, not a
  gate (suite handoff, section 11).

## Plan

- **Source of work:** the guides in `docs/implementation-guides/` (public, committed):
  - `suite-handoff.md`: the suite handoff. Start with "Start here", §10 is the phase
    plan (the build order, with progress marked), and §11 the test strategy.
  - `compare-spec.md`: the original Compare (Splitshot) product spec. Features and
    acceptance criteria (§9). The suite handoff takes precedence where they differ.

  They're Markdown, so `grep -n` them and read just the section you need. When a step
  finishes, mark it done in §10 in the same PR, and keep §5 ("Current state")
  accurate.
- **Picking the next item:** `git log --oneline -15` and `gh pr list --state all`. From #3
  on, PR titles name the "Phase N, step M" they implemented. #1 and #2 (image intake,
  resize and layout) came before that convention. Check their bodies against section 10
  before deciding which steps they cover.
- **Done when:** each step's "done when" in section 10.
- **Conventions skill:** `vite-conventions` (config, env vars, assets, aliases, plugins),
  `canvas-conventions` (the Compare canvas and annotations: coordinates and display scale,
  sizes, Preview-style selection, Transformer settings), plus the TDD and Konva rules in
  `CLAUDE.md`.

## Branching

- **Base branch:** `main`. A `develop` branch also exists on the remote but isn't the
  base.
- **Branch names:** `feature/<slug>` for features, `chore/<slug>` for tooling and setup.
- **Merge method:** merge commits
- **Stacked PRs:** allowed. Say so in the PR.
- **PR body:** Summary, **Done when (section 10, step N)**, Test plan, and **Follow-up
  for you**, for anything that needs the user, such as repo settings.

## Browser

- **Harness:** the project-scoped **Playwright MCP server** in `.mcp.json`
  (`@playwright/mcp`, pinned; added 2026-12-04). It runs your installed Chrome, headed so
  you can watch, with `--isolated` (fresh profile each session), `--caps vision`
  (coordinate mouse tools, needed to draw on the canvas), a 1440x900 viewport, and
  output in `.playwright-mcp/` (git-ignored). Claude Code asks once to approve the
  project's MCP servers, and they load at session start: after changing `.mcp.json`,
  restart. There's still no `@playwright/test` and no Playwright CLI (step 8 adds them),
  so browser-check's "scratch check" path doesn't apply.
  Tools (`mcp__playwright__*`):
  - `browser_navigate`, `browser_snapshot` (accessibility tree, for element refs),
    `browser_take_screenshot`, `browser_console_messages`
  - `browser_click`, `browser_type`, `browser_press_key`, `browser_select_option`
  - canvas: `browser_mouse_click_xy` (`clickCount: 2` for a double-click),
    `browser_mouse_move_xy`, `browser_mouse_down` / `browser_mouse_up` (freehand),
    `browser_mouse_drag_xy`. Coordinates are viewport CSS px.
  - `browser_evaluate` to read state; `browser_run_code_unsafe` for Playwright steps such
    as `setInputFiles`; `browser_drop` to drop files onto an element.
- **Permissions:** the read-only tools (`browser_snapshot`, `browser_take_screenshot`,
  `browser_console_messages`, `browser_network_request(s)`, `browser_find`,
  `browser_wait_for`) are pre-allowed in `.claude/settings.json`. Everything that acts
  on the page (clicks, typing, mouse, `browser_evaluate`, `browser_run_code_unsafe`)
  still prompts.
- **Canvas checks:** the local `canvas-check` skill (added at step 6, from step 5(c)'s and
  step 6's checks) has the procedure: load the sample pair, read the geometry, drive one
  scenario per `browser_run_code_unsafe` call, and verify by Konva numbers and screenshots.
  Two hooks were considered and skipped for now: lint-on-edit (lint already runs before
  each commit, and it would be noisy during test-first edits) and a PR-confirmation hook
  (`work-step` already asks before pushing).
- **URLs / accounts:** `http://localhost:5173/`, one page, no logins.
- **Sample images:** `apps/desktop/fixtures/expected.png` and `actual.png`
  (synthetic, 900x560, safe for a public repo: the button moves and changes color, and
  an error line appears). Load them with
  `browser_run_code_unsafe`: `page.locator('[aria-label="Choose file for Expected"]').setInputFiles('apps/desktop/fixtures/expected.png')`,
  and the same for "Actual". Paths are relative to the repo root.
- **Representative check:**
  1. Both slots render, with the headings "Expected" and "Actual", each with a "Paste,
     drop, or choose a screenshot" prompt and a "Choose file" button.
  2. Load the sample images. Each slot shows its preview, filename and "Clear", and the
     canvas appears.
  3. For canvas changes, read the geometry first:
     `browser_evaluate` on `() => { const s = Konva.stages[0]; const r = s.container().getBoundingClientRect(); return { left: r.left, top: r.top, scale: s.scaleX() } }`.
     A canvas point (x, y) is on screen at (left + x * scale, top + y * scale).
     With the sample pair at 1440x900: left 24, top 440, scale ≈ 0.772.
  4. Act with the mouse and keyboard tools, then check **both** a screenshot (read it)
     and the numbers: `window.Konva.stages[0].find('.annotation')` gives each
     annotation's node (`getClientRect()`, `text()`, `fontSize()`, `visible()`), and
     `findOne('Transformer').nodes()` the selection. Compare an overlay (the text
     editor) with the node it covers by their bounding rects.
- **Owner confirmation:** the browser tools are an extra check, not a replacement. The
  owner also confirms user-visible changes by eye before the PR is opened, so list what
  to look at, with the dev server left running.
- **Viewports / themes:** desktop (1440x900), for now.
- **Stale-build guard:** n/a. The dev server reflects the working tree.
- **PR screenshots:** n/a so far. If needed, use the kit's `publish-shots.sh`. Only the
  sample images above (the repo is public).
- **Tool quirks:**
  - `browser_take_screenshot` with a `filename` saves it **relative to the repo root**,
    not in `--output-dir`. Leave out `filename` (it's then auto-named in
    `.playwright-mcp/`), or give a path inside `.playwright-mcp/`.
  - The slot file inputs are visually hidden (`sr-only`) behind the "Choose file"
    button, so use `setInputFiles` on the hidden input, not a click.
  - Clipboard paste isn't driven yet. It's covered by `ImageSlot.test.tsx`.
  - The canvas cursor is set on the Stage's container, so it doesn't show in
    screenshots. `cursorFor` is unit tested.
  - Without a session restart, the same server can be driven over stdio (JSON-RPC
    `initialize`, then `tools/call`), headless, from a scratch script. That's how
    step 5(c)'s check was run before the server was loaded.
  - If the tools still don't load, fall back: the page contains `@vite/client`;
    `/src/main.tsx`, `/src/App.tsx` and `/src/components/ComparisonCanvas.tsx` each
    return 200 through `curl`; the dev log shows no errors. Say plainly that no visual
    check was done.

## CI

- **Workflows:** `.github/workflows/ci.yml` runs on PRs and pushes to `main`, with one
  job: `npm ci`, lint, typecheck, `npm run coverage`, build. It uploads the `coverage`
  artifact (14 days) even when tests fail. PR runs cancel superseded runs; each push to
  `main` gets its own group.
- **Required checks:** `Lint, typecheck, test, build` (the job name), required by the
  `main` ruleset along with a PR, and the branch must be up to date. Renaming the job
  drops it from the ruleset, so rename both together. Checkout uses
  `persist-credentials: false`.
- **Lighthouse / perf budgets:** n/a

## Dependencies

- **Package managers / lockfiles:** npm workspaces, one root `package-lock.json`. Use
  `npm ci`. Add a dependency to the workspace that uses it (`-w <workspace>`).
- **Upgrade policy:** Dependabot monthly (`.github/dependabot.yml`), with GitHub Actions
  minor/patch grouped and npm minor/patch grouped (one root lockfile covers every
  workspace). Majors come as separate PRs, and so does **TypeScript**, whose minors can
  change type-checking. Dependabot's default limit of 5 open PRs per ecosystem applies.
  Every Dependabot PR goes through `kit-ci:dependency-upgrades` before merge, with its
  triage posted on the PR. Merging one leaves the others stale under the up-to-date rule,
  so comment `@dependabot rebase` on each. A merge queue would avoid that, but it needs a
  repo owned by a GitHub organization. The Node version (`.nvmrc`) isn't managed by
  Dependabot; bump it by hand.
- **Held packages:** none
- **Tooling traps:** a Vite config change can affect both dev and test, because the
  workspace `vite.config.ts` is shared. Run `npm test` after any change to it.
- **Types packages:** `@types/node` follows the major in `.nvmrc`. Node types load only
  in the `tsconfig.node.json` files (root and `apps/desktop`, for `vite.config.ts`); the
  app uses `vite/client` and `packages/core` uses `"types": []`. For a types bump, check
  that `npm ls <pkg> --all` dedupes to one version, and typecheck with `tsc -b --force`.
- **Merge order for several open Dependabot PRs:** they all edit the one root
  `package-lock.json`, so they conflict with each other (and in `apps/desktop/package.json`
  when they touch neighbouring lines). Merge the grouped minor/patch PR first, then single
  majors one at a time, with `@dependabot rebase` and a green CI run on the new head
  between merges.
- **npm install-scripts warning:** `npm ci` prints `npm warn install-scripts ... Run npm
  install-scripts ls to review`, but `npm install-scripts ls` reports "No packages with
  unreviewed install scripts" (2026-12-03). It's noise for now. Re-check it when a new
  dependency is added.
- **Test tiers for dependency PRs:** today the Baseline (lint, typecheck, Vitest unit and
  component tests through `coverage`, build, Node import) is every automated test
  there is: no integration tests (no services) and no e2e yet. Rendering-affecting bumps
  (`konva`, `react-konva`, `react`, `vite`, `tailwindcss`) can change what the canvas
  draws, which jsdom can't see. Until Playwright lands (section 10, step 8), cover those
  with the browser check. Once it lands, add the e2e suite, and step 7's
  export-matches-screen pixel check, to the verification for those bumps and for any
  `@playwright/test` bump.

## Kit candidates

<!--
General lessons from this repo that could improve the shared kit skills. The
wrap-up skill adds them; the kit's harvest step reads them, brings each one into the
kit without project names, and reports the new status of each line it decided.

Format, one line each:
  - KC-<n> [<status>] YYYY-MM-DD (<kit skill, or "new">): <lesson>. Evidence: <commit/PR/what happened>

<n> counts up in this file: the next ID is one more than the highest here. Two
branches can pick the same number at once; the harvest renumbers the later line.
Status is one of:
  open               waiting for a harvest
  covered kit#<PR>   the kit took it in that PR
  deferred           the kit is waiting for evidence from another repo
  declined           the kit won't take it; it stays a note for this repo
A covered line shrinks to
  - KC-<n> [covered kit#<PR>] YYYY-MM-DD (<target>): <one-line summary>
with no Evidence part: the kit now holds the lesson. Deferred and declined lines keep
their evidence (a later harvest weighs it, and a declined line stays this repo's
note). Never delete a line, so its ID isn't reused. Lines in the older
format (no ID) are still read; they get IDs when a harvest's report is applied.
-->

- 2026-12-03 (kit-ci:dependency-upgrades): when several Dependabot PRs share one lockfile,
  check them pairwise for conflicts at triage (`git merge-tree --write-tree`, which touches
  no branch) and choose a merge order (grouped first, then majors). Pre-verify the later
  PRs on their current heads. After each `@dependabot rebase`, confirm that only the
  lockfile changed and that CI is green on the new head SHA, instead of repeating the
  full local baseline. The "Several security PRs at once" advice, that lockfile changes
  to different packages usually merge cleanly and can be tested in one combined
  worktree, didn't hold for npm. Evidence: #9, #10 and #11 all conflicted in
  `package-lock.json`, and #10 and #11 also in `apps/desktop/package.json`, so the
  combined worktree failed. #11 was pre-verified before #10 merged and needed only a
  CI-on-new-head check after its rebase.
- 2026-12-03 (kit-ci:dependency-upgrades): for a tool that runs checks, "run both
  versions" should mean the version the base branch's lockfile installs, not the bottom
  of the manifest range. When both versions print nothing, plant a known violation (a
  `debugger` and an unused variable) and confirm both report it identically, so the
  matching empty output isn't vacuous. Evidence: #9, where `main` resolved oxlint 1.94.0
  under `^1.90.0`. Both 1.94 and 1.95 printed nothing on the repo, and the planted file
  gave identical warnings from both.
- 2026-12-03 (kit-ci:dependency-upgrades): for a major bump of a test-matcher or test-setup
  library, prove the matchers still register: invert one assertion in a scratch copy and
  confirm the tests fail with the matcher's own error. A green suite alone can't
  distinguish that from matchers that silently stopped loading. Evidence: #11
  (`@testing-library/jest-dom` 8). Flipping `toBeInTheDocument()` to
  `not.toBeInTheDocument()` in `ImageSlot.test.tsx` failed 4 tests as expected.
- 2026-12-03 (kit-ci:dependency-upgrades, kit-ci:watch-pr-ci): add a one-command "wait for
  Dependabot's rebase, then its checks": loop until `gh pr view <n> --json headRefOid`
  differs from the old SHA, then `gh pr checks <n> --watch`, run in the background. Note
  that gh 2.105 sometimes prints a multi-line hint suggesting `gh event listen` (event
  subscriptions, in preview) after `pr view`/`pr checks`/`pr create`. In the wait loops it
  repeated about 10 times per wait and buried the output. `GH_NO_HINTS=1` is **not** a
  documented `gh` variable (it's absent from `gh help environment`) and didn't stop the
  hint on `pr create`, and in a later test the hint didn't appear with or without it. So
  don't rely on it: print only the lines the loop needs, and evaluate
  `gh event listen` as the waiting primitive once it's out of preview. Evidence: the
  rebase waits for #10 and #11 (twice) on 2026-12-03, and #16's `gh pr create`.
- 2026-12-03 (kit-ci:dependency-upgrades): add a "which test tiers" step to triage. Map
  each kind of bump to the test tiers that can actually detect a regression in it, and
  read them from the profile:
  - types and lint tools: typecheck and lint
  - test libraries: unit tests plus an inverted-assertion probe
  - rendering, UI and build tooling: e2e and visual or pixel checks
  - database drivers and ORMs: integration tests against a real database
  - everything: the unit suite

  When a needed tier doesn't exist yet, say so in the triage comment and use the
  manual check that stands in for it, rather than letting green unit tests imply
  coverage. Today the skill says "run the baseline" plus a browser check for tooling,
  without asking whether the baseline can see the change. Evidence: #9 bumped konva and
  vite. The 77 Vitest tests run under jsdom with Konva mocked, so they can't see canvas
  rendering, and with no e2e suite yet (section 10, step 8) the only rendering check was
  a module-serves check, recorded as "no visual check done".
- 2026-12-03 (kit-browser:browser-check): add a fallback for when the browser tools the
  profile names aren't loaded in the session: confirm the dev client is in the page,
  `curl` the entry and the key modules (each must return 200, which means it compiled),
  read the dev log for errors, and report explicitly that no visual check was done.
  Today the skill has no next step when the MCP tools are missing and the profile rules
  out Playwright. Evidence: #9's check (vite 8.4, konva 10.11), where
  `mcp__client__*` weren't available.
- 2026-12-04 (kit-testing:review-tests): for state-store code, add a checklist item to
  test no-op actions with a `subscribe` spy rather than by comparing state objects. A
  store can keep the same array (so `toBe(before)` passes) while still handing the
  library a new state object that notifies every subscriber (Zustand does this for
  `set(() => ({}))`). Evidence: #17. `expect(annotations).toBe(before)` passed while 6
  no-op actions each notified subscribers. `/code-review` found it, and a
  `vi.fn()` subscriber test then failed as expected before the fix.
- 2026-12-04 (kit-testing:review-tests, and any skill with shell loops): the Bash tool's
  shell here is zsh, which doesn't split an unquoted `$VAR` into words. A
  `F="a.test.ts b.test.ts"; vitest run $F` passes one nonexistent path, so every run
  "fails", and a flakiness loop reports 0/10 green on passing tests. Write paths
  inline, or use an array (`files=(a b); cmd "${files[@]}"`). Evidence: #17's flakiness
  check showed 0/10. Running the same tests directly passed, and the corrected loop was
  10/10. It happened again in step 6 (0/10, "No test files found"), and `$RANDOM` seeds in
  the same loop all came out equal; the array form was 10/10.
- 2026-12-04 (kit-testing:review-tests): have `mutate.sh` also write a tab-separated summary
  (number, file, result, log path) beside its Markdown table. Table cells escape `|` as
  `\|`, so cutting the table on `|` truncates rows whose mutation contains `||`.
  Evidence: #17, where the row for a `(id === null || ...)` mutation was cut off before its
  result and had to be re-run alone.
- 2026-12-04 (kit-dev:work-step, kit-ci:watch-pr-ci): "no checks reported" doesn't only
  mean a conflict with the base. Right after a push it also appears before the run has
  registered, and `gh pr checks --watch` then returns at once. Find the run for the
  pushed SHA (`gh run list --branch <b> --json databaseId,headSha`, retrying briefly
  until it appears), then `gh run watch <id> --exit-status`. Evidence: #16 (checks
  reported none while its run was `in_progress`) and #17 (the SHA-matched
  `gh run watch` gave `435d1aa success`).
- KC-1 [open] 2026-12-04 (kit-testing:review-tests): quick mode's scope for a commit,
  `git diff HEAD`, leaves out untracked files, so a feature's new modules and new test
  files (often most of the change) aren't in the diff that gets reviewed. Run
  `git add -N <paths>` (intent to add, which stages no content) first, or list
  `git ls-files --others --exclude-standard` alongside the diff. Evidence: step 5(c)'s
  branch, where 6 of the 16 changed files (3 sources and their 3 tests) were new and
  untracked.
- KC-2 [open] 2026-12-04 (kit-browser:browser-check, kit-dev:project-profile): when the
  profile's browser tools come from the client (present in some sessions, missing in
  others), recommend a project-scoped Playwright MCP server in `.mcp.json`, pinned, and
  have `project-profile` check for one. Probe it before writing the profile: `--help`
  for flags, and a JSON-RPC `tools/list` over stdio for the real tool names (canvas apps
  need `--caps vision` for the coordinate mouse tools). The same stdio route lets a
  session that started before the server was added still run the check headless.
  Evidence: #9 and step 5(c) had no browser tools; the stdio-driven check of 5(c) then
  measured the text editor and the committed text at the same rect.
- KC-3 [open] 2026-12-04 (kit-browser:browser-check): for canvas UIs (Konva, Fabric,
  plain `<canvas>`), check by numbers as well as screenshots. Read the scene graph with
  `browser_evaluate` (Konva sets `window.Konva`; `Konva.stages[0]` gives nodes,
  `getClientRect()` and the Transformer's nodes), map canvas to screen coordinates from
  the stage's rect and scale, and compare an HTML overlay with the node it covers by
  bounding rect. Also, `browser_take_screenshot` with `filename` writes relative to the
  workspace root, not `--output-dir`, so stray PNGs can land in the repo. Evidence:
  step 5(c), where 4 screenshots landed in the repo root and the rect comparison gave
  410,556 210.8x48 for both.
- 2026-12-04 (kit-testing:review-tests, kit-testing:playwright-e2e; revisit at section 10
  step 8): two e2e ideas the owner raised, to settle once this repo has real Playwright
  specs.
  - (a) An e2e-focused review: `review-tests` already covers e2e hygiene (its quick
    checklist's e2e section, mutation, flakiness) and `kit-agents:coverage-assessor` maps
    requirements to tests. The likely gap is a step that maps a feature's **user flows**
    to specs and lists the flows with no spec.
  - (b) A "write e2e for a new feature" skill: `playwright-e2e` covers how to write
    specs, and `work-step` step 4 sends page-level behavior to e2e. The likely gap is
    *choosing* the flows (which acceptance criteria need e2e and which unit tests already
    cover).

  Decide at step 8 whether each is a new skill or a section in the existing one.
  Separately, this repo will need a local **canvas e2e** skill: Konva shapes aren't in
  the accessibility tree, and step 7 already requires an export-matches-screen pixel
  check. Write it once step 8 shows what works. Evidence: the owner's request on
  2026-12-04, during step 5(a) (#17).
- KC-1 [open] 2026-12-04 (kit-dev:work-step): when a fix depends on how a library behaves
  (event bubbling, rendering flags, selector rules), read the installed source in
  `node_modules` before relying on it; reasoning from memory was wrong or unverified each
  time. Evidence: step 5(b), three Konva 10.11 facts. Transformer anchors cancel only drag
  events, so pointerdown reached the Stage and deselected the shape (the review's main
  finding, confirmed at `Transformer.js:692`). `strokeScaleEnabled: false` resets the whole
  context transform, display scale included (`Context.js:757`), which caused mixed-size
  annotations. A bare `findAncestor('Transformer')` matches `className`. Each was settled
  with one grep.
- KC-2 [open] 2026-12-04 (kit-dev:work-step): treat the interaction model as a product
  decision and confirm it before building, ideally against a reference app the owner names.
  Examples: modal tools vs. direct manipulation, what's selected after creating something,
  and what persists when inputs change. Evidence: step 5(b) shipped a modal Select tool and
  annotations that survived image changes. The owner compared it with macOS Preview, and
  both were reworked in the same branch (`beca780`, `bf63d6a`).
- KC-3 [open] 2026-12-04 (kit-dev:work-step, kit-testing:review-tests): a new test that passes
  before the implementation is suspect, especially after a signature change. Mutation-check
  it once the code exists, rather than trusting that it passed. Evidence: step 5(b)'s review
  fixes changed `onPointerDown(at, hitId)` to take an object. Three new tests (handle press,
  Escape, unmount) passed against the old code only because it misread the object and drew
  nothing. Mutations later proved each one catches its behavior.
- KC-4 [open] 2026-12-04 (kit-testing:review-tests): `mutate.sh` should let a mutation pick
  the Nth of several identical lines, and its notes should say to mutate a condition rather
  than delete a line that a following `else` depends on (which yields a `killed?` syntax
  error, not a test result). Evidence: step 5(b). The two identical `clearAnnotations()`
  calls in `store/imageSlots.ts` needed a manual backup, mutate and restore, and deleting
  `if (gesture.current) setDraft(...)` left a dangling `else`.
- KC-5 [open] 2026-12-04 (kit-browser:browser-check): extend the "no browser tools" fallback
  (see the 2026-12-03 browser-check candidate above) with a hand-off step. Give the user a
  numbered checklist with one expected outcome per behavior, keep the dev server running,
  and treat the screenshots they send back as the visual evidence. Evidence: step 5(b),
  where all visual checks ran this way. The owner's screenshots found three real issues: the
  canvas overflowing the page, soft and mixed-size annotations, and clunky modal selection.
- KC-6 [open] 2026-12-04 (new, or kit-dev:work-step): when a feature has an established
  reference app (Preview for markup, Figma for design), list its core interaction
  conventions at planning time and record the chosen ones in a repo conventions skill, so
  later steps build on them. Evidence: this repo's `.claude/skills/canvas-conventions`,
  written after step 5(b)'s Preview-driven rework, for 5(c), step 7 and multi-image to build
  on.
- KC-7 [open] 2026-12-04 (kit-browser:browser-check): a browser MCP session can silently
  drop back to `about:blank` mid-session. When a locator times out, take a snapshot
  before retrying anything; if the URL is `about:blank`, navigate again and redo the
  setup. Evidence: step 6, where `setInputFiles` timed out after 30 s, and the snapshot
  showed `about:blank` with an empty console.
- KC-8 [open] 2026-12-04 (kit-browser:browser-check): with no Playwright CLI in the repo,
  the MCP server's `browser_run_code_unsafe` is the "sequence" path. Run each scenario
  (act, then read state) as one call that returns numbers. It's one permission prompt
  instead of one per click, with no gaps between steps. Section 1's "switch to a scratch
  check for sequences" doesn't apply when there's no CLI. Evidence: step 6's undo/redo
  check: draw, move, 2 undos, 2 redos, a mode switch and another undo, all in one call
  that returned positions after each step.
- KC-9 [open] 2026-12-05 (kit-browser:browser-check, kit-dev:wrap-up): a browser MCP
  server's headed browser stays open after the check, until the session ends. Close it
  (`browser_close`) when the check is finished; a later call opens a new one. Leave the
  server process alone: the client starts stdio servers per session and stops them at
  exit. At wrap-up, also look for MCP server processes left over from crashed sessions:
  only those whose parent client process is gone. Never kill one whose parent is a live
  session (this one or another), since that breaks its tools. Evidence: after step 6
  (#21), the Playwright MCP Chrome (`--isolated`, headed) had been open about 22 hours;
  `browser_close` ended it, and the server (PIDs under this session's `claude` process)
  was left to exit with the session.
