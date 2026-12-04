# QA Evidence Kit: Suite Scoping and Implementation Handoff

**Scoping and handoff** | Suite name: **QA Evidence Toolkit** | Repo: `rdandrow/qa-evidence-toolkit` (public; renamed from `rdandrow/splitshot`) | Platform: macOS first | Audience: coding agents (Claude Code in VS Code or a terminal) and the project owner | Last updated: November 29, 2026

## Start here (for an agent with no prior context)

**What this is:** the scope for a connected suite of QA tools built by one QA engineer as both a portfolio and a set of genuinely useful day-to-day tools. The narrative is **capture, document, diagnose**:

1. **Compare** (Splitshot): capture two screenshots, normalize and annotate them, and export a side-by-side image.
2. **Report:** turn the annotated image plus logs and environment details into a clean, redacted, Jira-ready bug report.
3. **Triage:** read CI test results, find flaky tests, cluster failures by cause, and feed a prefilled bug draft back into Report.

**Current status:** Compare's first three build steps (scaffold, image intake, resize and layout) and all of Phase 0 (monorepo conversion, CI, `packages/core` with the evidence model, naming, license, and docs) are done. Phase 1 step 5 (annotations) is next. Section 5 describes exactly what exists, and section 10 marks progress. Everything else in this document is not built yet.

**Working principles**

- **Deterministic core:** every feature works with no AI. AI is an optional layer using the user's own API key.
- **Redact before anything leaves the machine:** exports and any AI call pass through the shared redaction step.
- **TDD by default** for logic, as the existing repo already does (see section 11 and the repo's `CLAUDE.md`).
- **Sanitized sample data only:** QA data is often proprietary. Never commit real company data, screenshots, or logs.
- **Preserve existing repo conventions** (section 5.3) rather than introducing new ones.
- **Tooling versions change quickly.** Follow current official docs for Electron, Playwright, Vitest, and any library you add.

**How to work:** read sections 1 to 5, then follow the phase plan in section 10 in order. Run tests, lint, and typecheck before every commit, commit after each step, and confirm the Git remote with the user before pushing. Ask the user before creating accounts, publishing packages, or changing the license.

## 1. Overview

QA engineers move between three kinds of work every day: spotting and proving a discrepancy, writing it up so a developer can act on it, and figuring out why automated tests keep failing intermittently. Most tools handle one of these. This suite connects them: an annotated screenshot flows into a bug report, and a flaky test failure flows into a prefilled bug draft. The result should be easy for a hiring manager to follow in a two-minute demo and genuinely useful in a real workflow.

## 2. Goals and non-goals

**Goals**

- Three modules that share one evidence model and one redaction engine.
- A desktop app (macOS first) for the interactive work, and a CLI for CI-time work.
- Clone-and-run for the portfolio phase, with a path to installers later.
- A short "how this was tested" write-up per module that feeds the portfolio website's case studies.

**Non-goals for v1**

- Hosted services, accounts, or a backend that pays for users' AI usage.
- Windows and Linux builds (revisit after the macOS version is solid).
- Direct Jira or GitHub issue creation (copy-to-clipboard first).
- Replacing test runners or CI systems; Triage only reads their output.

## 3. Decisions already made

| Decision | Choice |
| --- | --- |
| Packaging | Hybrid: one monorepo, with a shared core package, one desktop app containing Compare and Report, and a separate Triage package (CLI plus dashboard) |
| Desktop shell | Electron, macOS first; the app keeps running standalone in a browser during development |
| Language | TypeScript throughout, so code can be shared across packages |
| AI usage | Optional and off by default; each user supplies their own API key; never ship or commit a key |
| Audience | Both: start as a portfolio demo (clone and run), grow into tools real teams can use |
| Development method | TDD with Vitest and Testing Library, plus Playwright for end-to-end checks |
| Code hosting | GitHub: the existing repo, renamed from `rdandrow/splitshot` to `rdandrow/qa-evidence-toolkit` (GitHub redirects the old name) |
| Suite name | **QA Evidence Toolkit**. Packages use the `@qa-evidence-toolkit/*` scope |
| License | MIT (`LICENSE`, #7). Every workspace `package.json` sets `"license": "MIT"` |
| Existing repo | Keep it and convert in place rather than rebuilding; this preserves the test-first commit and pull request history and the conventions in `CLAUDE.md` |
| Evidence handling | All exports and AI calls go through a shared, deterministic redaction step |

## 4. Open decisions (need the owner)

| Item | Default until answered |
| --- | --- |
| Jira and GitHub integration | Copy-to-clipboard only in v1 |
| First triage input formats | JUnit XML and Playwright JSON |
| AI provider | Claude API by default behind a provider interface; confirm current model names in the Anthropic docs |
| When to start the Electron shell | After annotations and export work in the browser |
| Publishing to npm | No |

## 5. Current state of the repo

Snapshot of `main` as of November 29, 2026, including PR #6 (kit adoption and these guides), #7 (the MIT license), and the CI hardening that followed (token, Dependabot, and the `main` ruleset). Check for newer commits before relying on it.

### 5.1 What exists

- **Monorepo (Phase 0 step 1, #3):** npm workspaces (`apps/*`, `packages/*`). The app lives in `apps/desktop` (`@qa-evidence-toolkit/desktop`), moved with `git mv` so history is intact. At the root: `tsconfig.base.json` with project references, one `.oxlintrc.json`, and a `vitest.config.ts` that lists every workspace as a Vitest project. `packages/` doesn't exist yet.
- **CI (Phase 0 step 2, #4):** `.github/workflows/ci.yml` runs on pull requests and pushes to `main`. It fails first if any PDF is tracked ("No stray documents tracked", added in #6), then runs install, lint, typecheck, test with coverage (uploaded as an artifact, a guide and not a gate), and build. Actions are pinned to commit SHAs, and checkout doesn't persist the token. A ruleset on `main` requires a pull request and the `Lint, typecheck, test, build` check, with the branch up to date. Dependabot runs monthly.
- **Scaffold and tooling:** Vite 8, React 19, TypeScript 7, Tailwind CSS v4 (via `@tailwindcss/vite`), Konva 10 with `react-konva`, Zustand 5, Vitest 5 with Testing Library and jsdom, `@vitest/coverage-v8`, and oxlint.
- **Image intake (#1):** two image slots (labeled Expected and Actual) accepting clipboard paste, drag-and-drop, and file selection, with helper logic in `apps/desktop/src/lib` (`clipboard`, `dragDrop`, `image`, `useHtmlImage`).
- **Resize and layout (#2):** a pure `computeLayout` function (`apps/desktop/src/lib/layout.ts`) with four normalization modes (match height, match width, fit with letterboxing, stretch), an optional `gap` parameter (default 4 px, with no UI control yet), and unit tests. A `ComparisonView` has a normalization selector and a thin `ComparisonCanvas` wrapper that renders the result in Konva.
- **State:** Zustand stores `imageSlots`, `layoutMode` and `annotations` in `apps/desktop/src/store`, kept plain and serializable.
- **Annotation model (Phase 1 step 5a):** `apps/desktop/src/lib/annotations.ts` defines six annotation kinds (rectangle, ellipse, arrow, freehand, text, numbered marker) as plain data in composite-canvas coordinates, with pure create, move and resize (`transformAnnotation`, matching Konva's Transformer output) functions. The `annotations` store holds the list and the selection.
- **Annotation tools (Phase 1 step 5b):** an `AnnotationLayer` on the Konva stage and an `AnnotationToolbar`. Rectangle, ellipse, arrow, freehand and numbered-marker tools draw with live preview. Shapes are selected by clicking them with any tool (as in macOS Preview), then moved, resized (Transformer) or deleted (toolbar, Delete or Backspace). The canvas is displayed scaled to fit the page while staying at native resolution. Annotations follow their image when an image is replaced or cleared, or the normalization mode changes. The rules are in `.claude/skills/canvas-conventions`.
- **Text tool (Phase 1 step 5c):** click to place text and type it in place (an HTML textarea laid over the Stage, matched to the display scale), double-click text to edit it, Enter to commit, Escape to cancel. The editing session is the `textEditor` store. A hint under the editor names the keys (step 6).
- **Undo and redo (Phase 1 step 6):** the `annotationHistory` store records every change to the annotation list (selection isn't a step, 100 steps kept), through ⌘Z / ⇧⌘Z (Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y elsewhere) and toolbar buttons. Layout changes aren't steps: saved steps are re-placed on the new layout. A "?" button (or the ? key) opens a panel listing every canvas shortcut.
- **Core (Phase 0 step 3):** `packages/core` (`@qa-evidence-toolkit/core`) holds the shared evidence model: a versioned `Finding` type (`schemaVersion: 1`) and `validateFinding`, which returns every problem with a path. It's source-only (no build step), environment-neutral (no DOM or Node globals), and has its own Vitest project. The desktop app imports it by workspace name, through `toScreenshotAttachment` in `apps/desktop/src/lib/finding.ts`.
- **Tests:** unit and component tests next to the code, written test-first (389 tests as of step 6: 352 desktop and 37 core).
- **Agent setup:** a root `CLAUDE.md` describing structure, the TDD workflow, and commands. Shared agent workflows (running the app, driving it in a browser, work steps, CI, dependency upgrades) come from the agent-skills-kit plugins enabled in `.claude/settings.json`, with this repo's facts in `.claude/project-profile.md`. One local skill remains: `vite-conventions`, for Vite changes. These guides live in `docs/implementation-guides/`.
- **License (#7):** MIT, in `LICENSE` at the root, with `"license": "MIT"` in each workspace `package.json`.
- **Workflow:** feature (`feature/…`) and tooling (`chore/…`) branches, merged by pull request with merge commits.

### 5.2 What does not exist yet

PNG export and copy to clipboard, editable labels, the Electron shell, Playwright end-to-end tests, project save and load, and `packages/triage`.

### 5.3 Conventions to preserve

- `apps/desktop/src/lib/` holds framework-free logic (pure functions and hooks without JSX) and is fully unit tested.
- `apps/desktop/src/store/` holds one Zustand store per concern, with plain serializable state only (data URLs and primitives, never DOM or image handles) so undo, redo, and save or load stay possible.
- `apps/desktop/src/components/` holds React components. Konva-rendering components stay thin (props in, primitives out), and real logic lives in `src/lib`.
- **Konva testing exception:** jsdom has no canvas backend, so mounting a real Konva `Stage` under Vitest fails. Don't add a canvas polyfill just for that. Mock the Konva child when testing a wrapper component, and cover real canvas rendering with Playwright end-to-end checks (see section 11). Until Playwright is added, verify rendering by eye in a real browser.
- Workspaces import each other by package name (`@qa-evidence-toolkit/core`), never by relative path. Every new workspace `package.json` sets `"license": "MIT"`.
- Before calling frontend work done: tests green, lint clean, typecheck clean, and the change verified in a real browser (`kit-dev:run-locally`, then `kit-browser:browser-check`).

### 5.4 Differences from the original Splitshot plan

| Original plan | Reality |
| --- | --- |
| ESLint | oxlint |
| Playwright from the start | Not added yet; planned in section 11 |
| Standalone Electron app | Electron to be added later as a separate package inside the monorepo |
| Splitshot as the whole product | Splitshot is now the Compare module of a three-part suite |

**Keep or rebuild (decided: kept):** the repo was kept and converted in place, then renamed to `qa-evidence-toolkit`. GitHub redirects the old `splitshot` name. That preserved the test-first layout logic, the commit and pull request history that shows the TDD workflow, and the conventions in `CLAUDE.md`.

## 6. Target architecture

The repo is an npm-workspaces monorepo (converted in Phase 0 step 1, #3, using `git mv`, so history, tests, and conventions were preserved). The layout below is the target. `apps/desktop` and `packages/core` exist today. `packages/core` started with only a minimal evidence model; extract more into it only when a second consumer needs it. Do not build speculative abstractions.

```text
repo/
  apps/
    desktop/          Electron shell and React UI (Compare and Report modules); the app moved here in #3
  packages/
    core/             evidence model, redaction engine, exporters, report templates, AI provider interface
    triage/           CLI and dashboard for CI test results
  docs/               architecture notes, testing notes, demo scripts
  fixtures/           sanitized sample screenshots, logs, and CI result files
  .github/workflows/  CI
  package.json        workspaces and shared scripts
```

**Shared setup:** a base `tsconfig`, one root lint config, a single Vitest workspace configuration, and a `CLAUDE.md` at the root plus short per-package notes. Packages import each other through workspace names, not relative paths.

**How the pieces connect**

- Compare produces an annotated image and a finding stub (title, screenshots, annotations).
- Report takes the finding, adds steps, logs, and environment, applies redaction, and exports Markdown.
- Triage runs in CI or locally, writes a SQLite database and an HTML report, and can emit a finding stub for a failing cluster that Report can open.

## 7. Module specifications

### 7.1 Compare (Splitshot): remaining work

Functional scope carried over from the original Splitshot plan:

- **Annotations** on a layer above both images, able to cross the divider: rectangle, ellipse, arrow, text, freehand, and numbered markers; color and stroke options; select, move, resize, and delete.
- **Undo and redo** built on the serializable stores.
- **Export** the flattened composite as a full-resolution PNG, as a file or copied to the clipboard; the exported image must match the screen, including annotations and labels.
- **Editable labels** (for example Expected and Actual, or build numbers).
- **Electron shell** with native open and save dialogs and reliable clipboard access (macOS first).
- **Multi-image comparison (required; added by the owner on 2026-12-04):** compare three or more images side by side, for example a Figma mock with an iOS and an Android screenshot of the same screen. This is part of Compare's scope, not optional post-MVP work: Compare isn't complete without it. What it touches:
  - `computeLayout` and the normalization modes generalize from a pair to N cells. Match height and match width extend directly; fit and stretch use one shared cell size.
  - Image slots go from a fixed `'A' | 'B'` to a list, so a slot can be added or removed, with editable labels (Figma, iOS, Android), building on step 7's editable labels.
  - Annotations need no model change: they're stored in whole-canvas coordinates. `reconcileAnnotations` (step 5b) already keeps each annotation on the image that contains it as the layout changes; it generalizes from slots A and B to a list.
  - Show the canvas as soon as one image is loaded, with an empty panel for each missing image, so markup can start before every capture is in. Today nothing is drawn until both images exist, a simplification from the first build steps.
  - Mixed sizes are the normal case here (a phone screenshot beside a desktop-width mock), so test the layout modes with extreme aspect ratios (see the Compare spec's risks).
  - Open question for the owner: pair-based features (diff mode, the overlay slider) need a rule for which two images they compare, such as a chosen baseline against each of the others.
- **Post-MVP:** pixel diff mode with `pixelmatch`, an overlay slider, metadata stamping, project save and load, and a global capture hotkey (macOS requires the user to grant Screen Recording permission on first use, so plan a first-run prompt).

*Done when:* a user can paste two screenshots, annotate them, undo changes, and export or copy a PNG that matches what is on screen, in both the browser and the Electron app.

### 7.2 Report builder

**Inputs:** the Compare finding stub and annotated image, pasted logs and console output, HAR files, and environment details (OS, browser, app version, build, URL).

**Output:** a structured report in Markdown suitable for Jira and GitHub: title, summary, environment, steps to reproduce, expected versus actual, severity (optional), and attachments. Jira does not accept embedded data URLs, so export attachments as separate files alongside the Markdown and offer "copy image" for pasting directly.

**Behavior**

- Template-based and deterministic, with editable fields and a live Markdown preview.
- **Redaction preview:** show what will be redacted, let the user accept or override each item, and never export unredacted text by accident.
- Environment details can be filled from the machine automatically and edited.

**Later:** optional AI drafting (section 9), saved templates per team, and direct Jira or GitHub push.

*Done when:* a user can go from an annotated comparison to a pasted, redacted Jira-ready report in under a minute, and the output matches the saved template tests.

### 7.3 Flaky test triage

**Inputs:** JUnit XML and Playwright JSON reports, from files or a directory. Later: other runners.

**Pipeline**

1. **Ingest** results into a local SQLite database, keyed by run, commit, test, and attempt. Keep the schema simple: runs, tests, results, and failure signatures.
2. **Define flaky:** a test that both passes and fails on the same commit, or that passes only after a retry (Playwright marks such tests as flaky; confirm in the JSON schema).
3. **Cluster failures by signature:** normalize error messages and stack traces by stripping ANSI codes, line and column numbers, hex addresses, UUIDs and numeric IDs, timestamps, port numbers, and absolute path prefixes; keep the error type and the first meaningful frames; hash the result into a signature.
4. **Report:** flake rate per test, top failure clusters, trend over runs, and slowest or most-retried tests.

**Interfaces**

- **CLI:** `ingest`, `report`, and `serve` commands that run in CI and locally, and write a summary suitable for the GitHub Actions job summary.
- **Dashboard:** a self-contained HTML report, plus an optional local server for browsing history.
- **Link back:** from a failure cluster, produce a finding stub with the signature, representative error, affected tests, and trace link, which Report can open as a prefilled draft.

*Done when:* feeding the sanitized sample result files through the CLI produces correct flake rates and clusters (verified by tests against known answers), and a cluster can be turned into a prefilled bug draft.

## 8. Shared core

**Evidence model (sketch):** a `Finding` holding an id, title, timestamps, environment, steps, expected, actual, optional severity, notes, a list of attachments (screenshot, annotated image, log, HAR, trace link), and a record of redactions applied. Plain serializable data, versioned so saved files can be migrated.

**Redaction engine:** deterministic, configurable, and heavily tested. It detects API keys and tokens (bearer tokens, JWTs, common cloud and service key formats), cookies and authorization headers, email addresses, phone numbers, IP addresses, and URLs carrying tokens in query strings. It supports user-defined allow and deny patterns and returns both the redacted text and a list of what changed so the UI can show a preview. State plainly in the docs that redaction reduces risk but cannot guarantee that nothing sensitive remains, and that users should review output.

**Exporters:** Markdown (Jira and GitHub flavored), PNG, and JSON.

## 9. AI policy

- **Optional and off by default.** Every feature works without it.
- **Bring your own key.** The user pastes their own API key into settings. In the desktop app, store it with OS-backed secure storage (for example Electron's `safeStorage` or the macOS keychain); in the CLI, read it from an environment variable. Never ship, embed, or commit a key, because a key inside a distributed app can be extracted and the owner would pay for others' usage.
- **Redact first, then preview.** Run redaction before any request and let the user see exactly what will be sent.
- **Provider interface** in the core so the model provider can be swapped; default to the Claude API, and confirm current model names in the Anthropic docs.
- **Demo mode** with canned sample output so reviewers can try the AI features without a key.
- **Guardrails:** cap calls and payload size, treat all log and report text as untrusted data (it may contain instructions), and require the user to review AI output before it is saved or exported.
- A hosted service where the project owner pays for users' AI use is out of scope; it would need accounts, a backend, and rate limiting.

## 10. Phase plan

Each phase ends with a "done when" check. Commit after every step, work on feature branches, and keep CI green.

**Phase 0: monorepo conversion and shared core (do now, while the code is small)**

1. ✅ **Done (#3).** **Convert to npm workspaces** in a dedicated pull request using `git mv`, moving the app to `apps/desktop` and keeping history, tests, and conventions intact. *Done when:* every existing test, lint, typecheck, and build command passes from the root and the app still runs.
2. ✅ **Done (#4).** **Add CI** (GitHub Actions: install, lint, typecheck, test, build) at the root. *Done when:* a pull request shows green checks.
3. ✅ **Done.** **Create `packages/core`** with a minimal, versioned evidence model (the `Finding` type and validation), written test-first and imported by the desktop app through its workspace name. *Done when:* a core test passes and the desktop app imports a core type.
4. ✅ **Done.** **Name the suite, decide the license, and update the docs.** The suite is named (QA Evidence Toolkit), the repo is renamed, the root `README.md` and `CLAUDE.md` describe the monorepo, the license is MIT (#7), and each package has a short note (`apps/desktop/README.md`, `packages/core/README.md`). *Done when:* ✅ a `LICENSE` file is committed (#7), and the docs describe the monorepo, the suite, and each package.

**Phase 1: finish the Compare MVP (in `apps/desktop`)**

5. ✅ **Done (#17, #19, #20).** **Annotation model and tools**, test-first, with the model in `src/lib` and thin Konva rendering. *Done when:* all tools can create, select, move, resize, and delete shapes.
   - ✅ **5(a) done:** the annotation model (`src/lib/annotations.ts`: all six kinds, create, move, resize) and the `annotations` store (add, select, move, transform, setText, remove, clear), with no canvas yet.
   - ✅ **5(b) done:** the annotation layer, the toolbar (Select, Rectangle, Ellipse, Arrow and Marker tools, color, stroke width, Delete), and gesture logic for all six tools. It also covers:
     - select, move, resize and delete through Konva's Transformer
     - Preview-style direct manipulation: click a shape with any tool, and new shapes are selected
     - keyboard shortcuts
     - the canvas scaled to fit the page, with sizes chosen on screen
     - annotations following their image when an image or the mode changes

     The rules are in the local `canvas-conventions` skill.
   - ✅ **5(c) done (#20):** the freehand tool, and the text tool: click to place, edit in place in an HTML textarea matched to the display scale, double-click to re-edit, Enter commits, Shift+Enter adds a line, Escape cancels.
6. ✅ **Done.** **Undo and redo** on the serializable stores, plus a keyboard-shortcuts panel and a key hint for the text editor (owner-added). *Done when:* any annotation action can be undone and redone in tests.
7. ⏭️ **Next.** **Export to PNG and copy to clipboard, plus editable labels;** Compare also emits a finding stub through the core. *Done when:* exported pixels match the screen in a Playwright check and the stub validates against the core model. Note from step 3's review: core requires image attachments to have a positive width and height, but intake can load an SVG with no intrinsic size as 0×0. Decide whether intake rejects such files or normalizes them before the stub is built.
8. **Add Playwright** for the web build and write the first end-to-end tests (paste, annotate, export). *Done when:* they run in CI.
9. **Add the Electron shell** with native dialogs and clipboard. *Done when:* the app runs as a macOS desktop app and a Playwright Electron smoke test passes.

- **Owner-added, not yet scheduled: multi-image comparison** (three or more images, such as Figma, iOS and Android; see section 7.1). It's required before Compare, and the project, count as complete. It's left unnumbered so existing step numbers and PR titles stay valid. Suggested timing: after step 7, which adds editable labels and export, both of which it builds on. Schedule it by inserting it before the step it should precede, and mark it like the numbered steps.

**Phase 2: Report**

10. Redaction engine in the core, test-first, with a large set of known secret samples. *Done when:* known secrets are always caught and known safe strings are not mangled.
11. Report module UI: editable fields, Markdown preview, redaction preview, environment auto-fill, and export. *Done when:* the end-to-end flow from Compare to an exported report passes a Playwright test.

**Phase 3: Triage**

12. `packages/triage`: parsers for JUnit XML and Playwright JSON, SQLite ingest, flake detection, and signature clustering, all test-first against fixtures. *Done when:* fixtures yield exactly the expected flake rates and clusters.
13. CLI commands, the HTML dashboard, and a GitHub Actions summary output. *Done when:* the CLI runs in this repo's own CI against sample results.

**Phase 4: integration**

14. Triage cluster to a prefilled Report draft; Report attaches Compare images. *Done when:* the full capture, document, diagnose demo works end to end.

**Phase 5: portfolio polish**

15. README with a two-minute story, screenshots or GIFs, a demo video, sample data, CI badges, and a clone-and-run command (for example `npm install && npm run app`).
16. A "how this was tested" write-up per module, published as case studies on the portfolio website.

**Phase 6: separate, smaller repos (after the suite)**

17. MCP setup doctor (Appendix A).
18. LLM eval harness (Appendix B), if the owner wants to position toward testing AI products.

## 11. Test strategy

- **Unit and integration (Vitest and Testing Library):** TDD by default for everything in `src/lib`, stores, the core package, and triage. Keep the existing pattern of tests next to code.
- **End-to-end (Playwright):** covers what jsdom cannot, including real canvas rendering and export fidelity (pixel comparisons of exported images), the paste and drag flows, and the full Compare to Report flow. Add a smoke test for the Electron app using Playwright's Electron support (confirm its current status).
- **Redaction tests:** table-driven tests with known secret samples and known safe strings, plus a check that nothing unredacted reaches an exporter or the AI provider interface.
- **Triage tests:** sanitized fixture result files with hand-computed expected flake rates and clusters.
- **CI:** GitHub Actions on pull requests and `main`, with a macOS runner for the desktop smoke test, coverage reports uploaded as artifacts (a guide, not a hard threshold), and status badges in the README.
- **Quality gates:** lint, typecheck, and tests must pass before merge; keep Konva components thin per section 5.3.

## 12. Packaging and distribution

- **Portfolio phase:** clone and run from source. Document prerequisites and a single start command.
- **Later:** package the desktop app with an Electron packaging tool into a macOS disk image; this needs Apple Developer signing and notarization (a paid Apple Developer account) to avoid Gatekeeper warnings, and an auto-update decision. Do not start this until the owner wants real-team distribution.
- **Triage CLI:** runnable with `npx`-style invocation from the repo first; consider publishing later (an owner decision).
- **License:** MIT (see section 3).

## 13. Risks and things to verify

- **Scope creep:** three modules plus two later projects is a lot. Convert to the monorepo early while the codebase is small, finish the Compare MVP before starting Report, and cut features before cutting tests.
- **Premature abstraction:** extract the shared core only when a second consumer needs it.
- **Redaction is not a guarantee:** say so in the UI and docs, and keep tests growing as new secret formats appear.
- **Canvas testing gap:** jsdom cannot render Konva, so Playwright image-based checks are essential; keep them stable (fixed viewport, fixed fonts, tolerance for anti-aliasing).
- **Electron on macOS:** clipboard image handling, Screen Recording permission for capture hotkeys, and signing and notarization all need early verification.
- **Tooling drift:** the repo is on very recent major versions (for example Vite 8 and TypeScript 7); confirm library compatibility before adding dependencies.
- **Data confidentiality:** never use real company screenshots, logs, or test results in fixtures, demos, or screenshots.

## 14. Out of scope for now

Hosted or multi-user versions, Windows and Linux builds, direct Jira or GitHub issue creation, AI features that require a project-owned key, and test execution (Triage only reads results).

## Appendix A: MCP setup doctor (separate repo, outline)

A small CLI that lets a QA engineer define their MCP servers once and generate correct configuration for each AI client (for example Claude, VS Code, and Cursor), whose config formats and locations differ. It health-checks each server (connect, list tools, run a safe smoke call), flags missing environment variables, version drift, and risky permissions (for example write-capable tools), and ships QA-focused presets such as a browser automation server. The existing MCP Inspector already helps debug a single server, so the value here is multi-client config generation, QA presets, and safety checks. Same standards: TDD, CI, and a testing write-up.

## Appendix B: LLM eval harness (separate repo, outline)

A local tool for testing AI-powered features: define golden cases and rubrics, run them against one or more models or prompt versions, score the results, and diff runs to catch regressions. It positions the owner toward testing AI products. Scope in detail only if the owner decides to pursue it.
