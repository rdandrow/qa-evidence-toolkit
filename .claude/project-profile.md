# Project profile

<!--
Read by agent-skills-kit skills (kit-dev, kit-testing, kit-browser, kit-ci, kit-agents).
Facts about THIS repo only. The workflows live in the kit; Vite rules live in the
`vite-conventions` skill and the testing exceptions in CLAUDE.md.
This repo is public: no secrets or personal paths here.
-->

## Stack

npm-workspaces monorepo (`apps/*`, `packages/*`) for a suite of QA tools: Compare, Report,
and Triage. `apps/desktop` (`@qa-evidence-toolkit/desktop`) holds Compare and Report, as tabs: Vite 8,
React 19, TypeScript 7 (`~7.0.2`), Tailwind v4 (`@tailwindcss/vite`), Konva / `react-konva`,
and Zustand, with `fflate` for the report's `.zip` in a browser. `packages/core` (`@qa-evidence-toolkit/core`) is the shared evidence model
(`Finding` and `validateFinding`), the redaction engine (`redact`), HAR trimming (`trimHar`), and the Markdown and JSON exporters
(behind `redactFinding`): source-only TypeScript with no build step, imported by
workspace name. `packages/triage` (`@qa-evidence-toolkit/triage`) reads CI test reports (JUnit XML and
Playwright JSON), also source-only, with `saxes` for XML. Tests use Vitest 5 and Testing Library in jsdom. Lint is oxlint. Node comes
from `.nvmrc` (26). There's no backend and no auth. The Vite dev
server is the whole app in a browser; Electron 45 wraps the built page as a macOS app
(`apps/desktop/electron`, see `CLAUDE.md` → Desktop shell).

- **Published formats:** no schema files; the checks are in code.
  - A finding (`Finding` in `packages/core/src/finding.ts`, documented in
    `packages/core/README.md`; tests in `finding.test.ts` beside it). `validateFinding` reads
    it and `exportJson` writes it, which no screen offers yet. When its shape changes, bump
    `FINDING_SCHEMA_VERSION` and add a step to `MIGRATIONS`; never change what an existing
    version means
  - A report: `report.md` with its attachments beside it, as a folder from the desktop app or
    one `.zip` from a browser. The Markdown is `exportMarkdown`'s
    (`packages/core/src/export/markdown.ts`, tests in `markdown.test.ts`), the names are
    `apps/desktop/src/lib/reportExport.ts`'s. No version number: people read it
  - A HAR attachment: `trimHar` (`packages/core/src/har/trimHar.ts`, tests in
    `trimHar.test.ts`) reads any HAR and writes a smaller HAR 1.2
  - The safe list the app saves and reads back, in the browser's storage
    (`apps/desktop/src/store/keepList.ts`, tests in `keepList.test.ts`): `version: 1`.
    `readSavedList` leaves out what it doesn't know. Raise the version only together with a
    `migrate` function: without one, Zustand drops what the user saved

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
- **Desktop app:** `npm run app` builds and opens it (run it in the background: it stays in
  the foreground until the window is closed). It uses no port. On a new machine, and after an
  `electron` bump, run `npm run electron:install` first.
- **Services:** n/a
- **Production build:** `npm run build`, which runs `tsc -b` and then each workspace's
  `build` (the desktop one is `tsc -b && vite build && npm run build:electron`), so every build path type-checks.
  Plain `vite build` alone doesn't.
- **Worktree setup:** nothing to generate. Install with `npm ci` from the worktree's
  root, and **never symlink `node_modules`** in: it holds the workspace links
  (`@qa-evidence-toolkit/* -> apps/*`, `packages/*`), so a worktree would import the main checkout's
  sources. The only env file is the tracked `apps/desktop/.env.e2e` (the e2e build's mode), which a checkout already has. If a gitignored `.env*.local` appears (see
  `vite-conventions`), copy it from the main checkout first.
- **Quirks:** the first boot after a `package.json` change re-optimizes dependencies and
  logs an extra line before `VITE vX ready`. That's not a failure.
- **Images:** n/a (no container images)

## Test

- **Baseline (all gates):** `npm run lint && npm run typecheck && npm run coverage && npm run build && npm run check:node-import && npm run e2e && npm run e2e:desktop`.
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
    (`check:node-import` exercises `@qa-evidence-toolkit/core` and `@qa-evidence-toolkit/triage`)

  Vitest's `--changed <ref>` exists, but on a branch with `packages/core` changes it
  reported "No changed files found" against `origin/main`, so check its output
  before relying on it for changed-only runs. Read counts with `NO_COLOR=1`.
- **E2E:** `npm run e2e` (Playwright, Chromium, from the repo root; added at step 8). It
  builds the **e2e build** (`npm run build:e2e -w @qa-evidence-toolkit/desktop`: `vite build
  --mode e2e` into `apps/desktop/dist-e2e`, the production bundle plus the test-only state
  reader) and serves it with `vite preview` on **port 4317**, never reusing a server and
  never the dev server. Config: `apps/desktop/playwright.config.ts`. Specs, the page
  object, data and support helpers: `apps/desktop/e2e/`. One spec:
  `npm run e2e -- e2e/annotate.spec.ts` (add `-g "<title>"` for one test); flakiness:
  `npm run e2e -- --repeat-each 10`. Browsers: `npm run e2e:install` once per machine
  and after a `@playwright/test` bump. Conventions: `kit-testing:playwright-e2e`, then the
  local `canvas-e2e` skill; review with `kit-testing:review-tests` and `canvas-e2e`'s **Reviewing**. For readable counts use `-- --reporter=dot` (or `line`), not
  `NO_COLOR=1`: Playwright sets `FORCE_COLOR` for its workers, and Node then prints a
  warning per process. The report is in
  `apps/desktop/playwright-report/`, traces for failures in `apps/desktop/test-results/`
  (both git-ignored).
- **Desktop E2E:** `npm run e2e:desktop` (macOS) builds the e2e page and the Electron side, then
  runs `apps/desktop/e2e-desktop/` against the real app, opening a window per test. It leaves out
  `@clipboard` specs, which overwrite the Mac's clipboard; `CI=1` runs them too. Playwright's key
  presses never reach a macOS menu, so menu items are clicked and the real keys are checked by hand.
- **Types / lint / format:** `npm run typecheck` (`tsc -b` over every project reference);
  `npm run lint` (`oxlint --deny-warnings --report-unused-disable-directives`, one `.oxlintrc.json` for
  the repo: the `react`, `typescript`, `oxc`, `jsx-a11y` and `vitest` plugins, plus
  `no-restricted-imports` against relative imports across workspaces (a path through
  `packages/` or `apps/`, or up and into another directory's `src`); no baseline or
  suppressions file; inline suppressions only as `CLAUDE.md` allows: `git grep oxlint-disable` lists them). There's no formatter
  script.
- **Generated code:** n/a
- **Mutation testing:** manual only (`kit-testing:review-tests`).
- **Test locations:** tests sit next to the code (`*.test.ts(x)`). Logic in
  `apps/desktop/src/lib`, `src/store`, and `packages/core` is fully unit-tested. The jsdom
  setup is in `apps/desktop/src/test/setup.ts`, and the desktop `vite.config.ts` is also its
  Vitest config. `packages/core` and `packages/triage` have their own `vitest.config.ts` (node environment);
  triage's collects only `src`, because `fixtures/source` holds the made-up tests its sample reports came from. **Konva exception:** jsdom has no canvas backend, so a real `<Stage>`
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
  sizes, Preview-style selection, Transformer settings), `app-conventions` (everything
  around the canvas: the module tabs and what each view mounts, the menu and stray pastes per
  view, the close check, forms, the two-column layout, and the Report module with its
  redaction gate), `desktop-bridge` (a call between the page and the Electron shell), plus the
  TDD and Konva rules in `CLAUDE.md`.

## Branching

- **Base branch:** `main`. A `develop` branch also exists on the remote but isn't the
  base.
- **Branch names:** `feature/<slug>` for features, `chore/<slug>` for tooling and setup.
- **Merge method:** merge commits
- **Stacked PRs:** allowed. Say so in the PR.
- **Audit fixes:** an audit of a specific PR or branch (by any agent, including a sub-agent
  or an independent reviewer) commits its fixes to that branch and pushes to its existing
  PR. It doesn't stack a new branch or open a second PR on top. Open a PR only when the
  branch has none.
- **PR body:** Summary, **Done when (section 10, step N)**, Test plan, and **Follow-up
  for you**, for anything that needs the user, such as repo settings.

## Browser

- **Harness:** the project-scoped **Playwright MCP server** in `.mcp.json`
  (`@playwright/mcp`, pinned; added 2026-12-04). It runs your installed Chrome, headed so
  you can watch, with `--isolated` (fresh profile each session), `--caps vision`
  (coordinate mouse tools, needed to draw on the canvas), a 1440x900 viewport, and
  output in `.playwright-mcp/` (git-ignored). Claude Code asks once to approve the
  project's MCP servers, and they load at session start: after changing `.mcp.json`,
  restart. `@playwright/test` is installed too (step 8), a different version from the MCP
  server's bundled one, so a scratch check can also be a throwaway spec: Playwright only collects files
  under `e2e/` (`testDir`), so put it there, run it with `npm run e2e -- e2e/<file>`,
  and delete it afterwards unless it's meant to stay.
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
  1. Both slots and "+ Add image" render, each slot with its label in a text field ("Expected", "Actual"), a
     "Paste, drop, or choose a screenshot" prompt and a "Choose file" button.
  2. Load the sample images. Each slot shows its preview, filename and "Clear", and the
     canvas appears.
  3. For canvas changes, read the geometry first:
     `browser_evaluate` on `() => { const s = Konva.stages[0]; const r = s.container().getBoundingClientRect(); return { left: r.left, top: r.top, scale: s.scaleX() } }`.
     A canvas point (x, y) is on screen at (left + x * scale, top + y * scale).
     With the sample pair at 1440x900: left 24, top 230, scale ≈ 0.772.
  4. Act with the mouse and keyboard tools, then check **both** a screenshot (read it)
     and the numbers: `window.Konva.stages[0].find('.annotation')` gives each
     annotation's node (`getClientRect()`, `text()`, `fontSize()`, `visible()`), and
     `findOne('Transformer').nodes()` the selection. Compare an overlay (the text
     editor) with the node it covers by their bounding rects.
- **Report check** (any change to Report or the tabs; the rules are in `app-conventions`):
  1. Load the sample pair in Compare, draw one shape, and press "Start report" in the
     toolbar. Report shows, the title is "Expected vs Actual", the OS field is filled, and
     the attachments list both screenshots and the annotated comparison.
  2. Fill the fields with a secret in them (an email in a step, `?token=` in the URL). The
     preview shows each as a highlighted `[REDACTED:…]`, with the count above it, and never
     the value.
  3. Read screenshots at 1440x900 and 900x700, light and dark. At 900 the preview sits under
     the fields at its full height: `() => { const p = document.querySelector('[data-testid=report-markdown]'); return p.scrollHeight <= p.clientHeight + 1 }`
     is true. Look at each group's heading row: its action stays beside the title.
  4. The redaction review above the preview lists each value: press Keep on the email (the
     preview shows it, the bottom bar says "1 kept"), and Add to safe list on an IP address (the
     row says "On your safe list", and the review keeps its height). A credential (`Bearer eyJ…`) shows shortened until its eye button.
  5. Add a log (paste box) and a HAR; Export downloads `report-….zip` in a browser, and so does
     ⌘S / Ctrl+S with the caret in a field. Read `report.md` in it: the kept values are there,
     nothing else found is.
  6. Switch back to Compare: the canvas and the shape are there, and the button reads
     "Update report". The console has no errors.
- **Owner confirmation:** the browser tools are an extra check, not a replacement. The
  owner also confirms user-visible changes by eye before the PR is opened, so list what
  to look at, with the dev server left running.
- **Viewports / themes:** desktop (1440x900), and 900x700 for how the bars wrap; light and dark,
  following the system (`colorScheme` in Playwright, `browser_emulate_media` in the MCP server).
- **Stale-build guard:** n/a. The dev server reflects the working tree.
- **PR screenshots:** n/a so far. If needed, use the kit's `publish-shots.sh`. Only the
  sample images above (the repo is public).
- **Tool quirks:**
  - `browser_take_screenshot` with a `filename` saves it **relative to the repo root**,
    not in `--output-dir`. Leave out `filename` (it's then auto-named in
    `.playwright-mcp/`), or give a path inside `.playwright-mcp/`.
  - The slot file inputs are visually hidden (`sr-only`) behind the "Choose file"
    button, so use `setInputFiles` on the hidden input, not a click.
  - In a browser check, clipboard paste isn't driven with a real clipboard (the e2e specs do
    drive one: `ComparePage`'s paste helper); a synthetic `paste` event on
    `window` with a `DataTransfer` works (the listener is on the window). The rules are
    covered by `ImageSlot.test.tsx`, `useSlotPaste.test.ts` and `pasteTarget.test.ts`.
    `data-active="true"` marks a slot the user pressed, and only that: with nothing
    pressed the target is the first empty slot, which has no attribute, and keyboard
    focus doesn't set it.
  - The canvas cursor is set on the Stage's container, so it doesn't show in
    screenshots. `cursorFor` is unit tested.
  - Without a session restart, the same server can be driven over stdio (JSON-RPC
    `initialize`, then `tools/call`), headless, from a scratch script. That's how
    step 5(c)'s check was run before the server was loaded.
  - If the tools still don't load, fall back: the page contains `@vite/client`;
    `/src/main.tsx`, `/src/App.tsx` and `/src/components/ComparisonCanvas.tsx` each
    return 200 through `curl`; the dev log shows no errors. Say plainly that no visual
    check was done.

## Audit

This repo's facts for the kit's `kit-dev:audit-pr` skill.

- **Gates:** the **Baseline** line in **Test**. An audit that skips `npm run e2e` or
  `npm run e2e:desktop` says so.
- **Lenses:** what this repo has added, each from a finding:
  - **Each tab, both ways.** Only the shown module is mounted. For anything in the header or
    a store (a notice, the active slot, a load on the way), switch tabs with it there and
    look again. Found: "Switch to the Compare tab" stayed in the header in Compare (#39).
  - **Desktop-only paths from every tab.** A menu command reaches whichever view is mounted:
    run it from Compare and from Report (see the faked bridge below).
  - **Two readings.** The preview, Copy and Export redact with `redactReport`: once with
    nothing kept, then with the kept values as `allow`. Anything new that changes what's kept
    (a list entry, a rule) must keep a credential off the list and out of `allow` unless kept
    for this report: try it with a value two rules find.
  - **Encoded forms, where no other rule hides them.** A HAR's URLs carry values
    percent-encoded. Put each in a query parameter no token rule takes (`?q=`, not `?token=`),
    and try the forms a browser writes: `%2B` for `+`, `%3A` for `:`, `%40` for `@`. Found: a
    plus address's name left before `%2B`, and the export spec's encoded check passing only
    because every value sat after `token=` (#40).
  - **Where focus is after each press.** A control that unmounts on its own press drops focus
    to the page. Read `document.activeElement` after each button in a list of rows. Found: the
    redaction review's Keep and safe-list buttons (#40).
  - **Structured text through the text rules.** Text with a grammar (JSON) that's redacted as
    plain text can stop parsing: check the output still reads back, with quotes and backslashes
    in the values. Found: a redacted HAR that wasn't JSON (#40).
  - **Redaction seams.** Anything that reads the Markdown back (the preview's highlights,
    counts) depends on the exact placeholder form `redact.ts` and `markdown.ts` write: give
    it pasted placeholders, escaped ones, and secrets in attachment names and link targets.
  - **Another tool's report, with its switches on.** A parser of what a runner writes is tested on
    files from one run on one machine. Run the tool again as CI and a terminal do
    (`FORCE_COLOR=1`, another reporter option, a project with its own `testDir`) and parse that.
    Found: Playwright's JSON colors the code frame and the stack of every error after the first,
    and Triage's parser recognized neither (#43).
- **Probes:**
  - **Core and `src/lib`, in plain Node:** a scratch `.mts` that imports
    `packages/core/src/index.ts` and a framework-free file such as
    `apps/desktop/src/lib/redactionReview.ts` by absolute path runs with
    `node --experimental-strip-types <file>` from the repo root (the workspace name
    resolves there). Used to push edge-case drafts through `redactReport`, and reports through
    `packages/triage/src/index.ts`. Only a file whose
    own imports are core or have extensions loads: `lib/report.ts` imports
    `./redactionReview` without one (Vite resolves it, Node doesn't).
  - **The desktop bridge, faked in a browser:** with the dev server running, give the page
    a `window.desktopApp` before it loads, through the Playwright MCP server's run-code
    tool: `page.addInitScript` that sets a `Proxy` whose known members are the ones under
    test (`openImages` returning `{ files: [{ name, type, bytes }], leftOut: 0 }`,
    `systemVersion`, and `onCommand: (fn) => { window.__cmd = fn; return () => {} }`) and
    whose other members are no-ops; then `page.goto`, and choose a menu item with
    `page.evaluate(() => window.__cmd('open'))`. Each view registers its own listener on
    mount, so `__cmd` is always the shown view's. This checks the page's side only; the
    shell's side is `npm run e2e:desktop`.
- **Report:** as a PR comment headed "Audit report", once the owner says to post it.

## CI

- **Workflows:** `.github/workflows/ci.yml` runs on PRs and pushes to `main`, with three
  jobs. `desktop` ("Desktop app (macOS)", on `macos-latest`): `npm ci`, `npm run electron:install`,
  `npm run e2e:desktop`; it isn't a required check yet (suite handoff, section 11). `quality`: `npm ci`, lint, typecheck, `npm run coverage`, build, `npm run check:node-import`. `e2e`
  ("End-to-end (Playwright)"): `npm ci`, `npm run e2e:install`, `npm run e2e`. `quality` uploads the `coverage`
  artifact (14 days) even when tests fail. PR runs cancel superseded runs; each push to
  `main` gets its own group.
- **Required checks:** `Lint, typecheck, test, build` and `End-to-end (Playwright)` (the job
  names; the second added 2026-12-07), required by the `main` ruleset along with a PR,
  and the branch must be up to date. Renaming a job drops it from the ruleset, so rename
  both together. Checkout uses
  `persist-credentials: false`.
- **Security scanning:** Dependabot alerts and security updates, and CodeQL default setup (no workflow file; it runs as the `CodeQL` workflow on pushes to `main`, on PRs, and on a schedule), all turned on 2026-12-07. CodeQL isn't in the `main` ruleset.
- **Lighthouse / perf budgets:** n/a
- **Artifacts:** `ci.yml`'s `quality` job ("Lint, typecheck, test, build") uploads `coverage` (`coverage/`, kept 14 days) whenever the test step ran, including when tests failed; its `e2e` job uploads `playwright-report` (the HTML report and `test-results/` traces, kept 14 days) the same way, and the `desktop` job `playwright-report-desktop`
- **CI quirks:** in CI (`process.env.CI`) Playwright forbids `test.only`, retries twice,
  and records a trace on the first retry; a test that passes only on retry is reported
  as flaky, fails the run (`failOnFlakyTests`) and is a bug to fix. The e2e job runs on Linux, where fonts differ from
  macOS: the pixel checks compare two images from the same run, never a stored image. The
  canvas font is already pinned (Inter, bundled), but a spec that compares with a stored image
  would still meet Linux's anti-aliasing and rendering differences (suite handoff, section 7.1).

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
- **Electron:** its package has no install script any more; the app itself is fetched by
  `npm run electron:install`, or on first use. A new major changes its Node version: update
  `build.target` in `vite.electron.config.ts`.
- **Tooling traps:** a Vite config change can affect both dev and test, because the
  workspace `vite.config.ts` is shared. Run `npm test` after any change to it.
- **Types packages:** `@types/node` follows the major in `.nvmrc`. Node types load only
  in the `tsconfig.node.json` files (root, for the Vitest configs; `apps/desktop`, for its Vite
  configs), `apps/desktop/tsconfig.e2e.json` and `tsconfig.electron.json` (with `electron`); the
  app uses `vite/client` and `packages/core` uses `"types": []`. For a types bump, check
  that `npm ls <pkg> --all` dedupes to one version, and typecheck with `tsc -b --force`.
- **Merge order for several open Dependabot PRs:** they all edit the one root
  `package-lock.json`, so they conflict with each other (and in `apps/desktop/package.json`
  when they touch neighbouring lines). Merge the grouped minor/patch PR first, then single
  majors one at a time, with `@dependabot rebase` and a green CI run on the new head
  between merges.
- **npm install-scripts warning:** `npm ci` prints `npm warn install-scripts ... Run npm
  install-scripts ls to review`, but `npm install-scripts ls` reports "No packages with
  unreviewed install scripts" (2026-12-03). Since `@playwright/test` was added
  (2026-12-07) it names `fsevents`, an optional macOS file watcher Playwright pulls in;
  it isn't approved and nothing needs it. Re-check when a new dependency is added.
- **Test tiers for dependency PRs:** today the Baseline (lint, typecheck, Vitest unit and
  component tests through `coverage`, build, Node import, and the Playwright suites:
  `npm run e2e`, which drives the real canvas, and `npm run e2e:desktop`, the Electron app)
  is every automated test there is.
  Rendering-affecting bumps (`konva`, `react-konva`, `react`, `vite`, `tailwindcss`) can
  change what the canvas draws, which jsdom can't see: the e2e suite checks behavior and
  geometry, plus pixel checks within one run: an export against a screenshot of the canvas
  (`export.spec.ts`, which also compares a light and a dark export; `multiImage.spec.ts` compares two exports and `labels.spec.ts` the label band before and after an edit), which shows whether export and screen still agree, not whether
  both changed together, so still look at the canvas in the browser for those. A `@playwright/test` bump needs
  `npm run e2e:install` (new browser build) and a `--repeat-each 10` run.
