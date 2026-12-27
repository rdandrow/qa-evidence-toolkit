# QA Evidence Kit: Suite Scoping and Implementation Handoff

**Scoping and handoff** | Suite name: **QA Evidence Toolkit** | Repo: `rdandrow/qa-evidence-toolkit` (public; renamed from `rdandrow/splitshot`) | Platform: macOS first | Audience: coding agents (Claude Code in VS Code or a terminal) and the project owner | Last updated: December 14, 2026

## Start here (for an agent with no prior context)

**What this is:** the scope for a connected suite of QA tools built by one QA engineer as both a portfolio and a set of genuinely useful day-to-day tools. The narrative is **capture, document, diagnose**:

1. **Compare** (Splitshot): capture two to four screenshots, normalize and annotate them, and export a side-by-side image.
2. **Report:** turn the annotated image plus logs and environment details into a clean, redacted, Jira-ready bug report.
3. **Triage:** read CI test results, find flaky tests, cluster failures by cause, and feed a prefilled bug draft back into Report.

**Current status:** all of Phase 0 (monorepo conversion, CI, `packages/core` with the evidence model, naming, license, and docs) is done, and so are Compare's image intake, resize and layout, annotations, undo and redo, labels, export, multi-image, UI polish and the Electron shell: all of Phase 1. In Phase 2 (Report), step 10, the redaction engine, is done, and so is step 11(a), Report's core (`Finding` version 2, the redaction gate and the exporters). Step 11(b), the Report UI, is done too: 11(b)1, the Report tab, and 11(b)2 and 11(b)3 (redactions, attachments and export, one PR at the owner's invitation to batch), which finish Phase 2. Phase 3 (Triage) is next, with its decisions in section 4. Section 10 marks progress and says which step is next; section 5 describes exactly what exists. Everything section 10 doesn't mark done is not built yet. An audit on December 7, 2026 checked the built steps against this plan; its results are folded into sections 4, 7, 8, 10, 11 and 13.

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
| When to start the Electron shell | Done: it was added at step 9 (#35), after annotations and export worked in the browser |
| Publishing to npm | No |
| Where the Electron shell lives | Decided 2026-12-10: inside `apps/desktop`, in its own `electron/` folder. Projects that ship only a desktop app do this; those that also ship the same interface on the web split it. Revisit if a hosted version is ever wanted |
| When the desktop window closes | Decided 2026-12-10: the app quits, and asks first when the comparison has changed since it was last exported or copied. Revisit with project save and load |
| When the AI layer (section 9) is built | After Phase 4, as its own step. No numbered step builds it today, so v1 ships without it unless the owner schedules one |
| Secrets visible in screenshots | The redaction engine is text-only. Default: say so in the UI and docs, and leave a redact-box annotation tool for after the MVP |
| The longest label | 60 characters (`LABEL_MAX_LENGTH`). Since the UI polish pass the card counts the characters from 45 on, and cuts a long label with an ellipsis while it isn't being edited (the field shows about 25). Lower the limit if testing shows long labels get in the way |
| The app's look and feel | Decided 2026-12-10: macOS Preview as the reference, a compact toolbar of icon buttons with tooltips, light and dark following the system, and "QA Evidence Toolkit" with the module's name in the header |
| What redaction removes | Decided 2026-12-12: a secret becomes `[REDACTED:<rule>-<n>]`, the same value getting the same number throughout; IP addresses are redacted except loopback (`127.x.x.x`, `::1`) and `0.0.0.0`, private ranges included; phone numbers only in strict formats (international with a `+`, or North American with separators); vendor keys from AWS, GitHub, Stripe, Slack, Google, OpenAI and Anthropic, matched by their documented prefixes. No generic `key=value` rule yet |
| Scheduled mutation testing | None: mutations are run by hand in review (`kit-testing:review-tests`). Option: a weekly job over `src/lib`, `src/store` and `packages/core`; check that the tool supports the installed Vitest first |
| A coverage threshold in CI | None: coverage stays a guide. Option: a floor on `src/lib`, `src/store` and `packages/core` only, where the rule is already "fully unit tested" |
| The Report screen | Decided 2026-12-13: Compare and Report are tabs in the header. Report has its fields on the left and, on the right, the preview and the redaction review, with the redaction count beside Export in a bar at the bottom; below a narrow width the preview goes under the fields. The preview is the Markdown text itself, monospace, with each placeholder highlighted (no Markdown renderer, so report text never becomes HTML in the app) |
| Which HAR fields are kept | Decided 2026-12-13: each entry's method, URL, status, timings, and the type and size of the request and response. No headers but `Content-Type`, no cookies, and no bodies. Redaction then runs on what's left |
| The Markdown template | Decided 2026-12-13: as built in 11(a) (`exportMarkdown`) |
| Images in a report | Decided 2026-12-13: every image attachment is drawn again as a PNG on export, which drops its metadata and turns an SVG into pixels; the redaction review says that text in screenshots isn't redacted |
| How a report is exported | Decided 2026-12-13: the desktop app writes a folder (`report-YYYY-MM-DD-HHMM/`) holding `report.md` and each attachment; a browser downloads the same files as one `.zip` |
| What Report keeps unredacted | Decided 2026-12-13: everything a rule finds is redacted by default, and the redaction review offers Keep or Redact for each match, kept everywhere in that report (`redactFinding`'s `allow`). An "Always keep" list, saved in the app, holds exact values or email domains (test accounts, a staging server's IP, a test phone number) that are never redacted and show in the review as kept. Tokens, keys, passwords, cookies and authorization values can be kept per report but never saved to the list. URLs are already kept whole: only a secret query value and a password in a URL go |
| How the redaction review shows a value | Decided 2026-12-14: an email, IP address or phone number in full; a credential shortened to its start and end (`eyJhbG…bHVl`) with a button to show it whole, so a shared screen doesn't give it away. The review sits above the preview |
| How logs and HARs get into a report | Decided 2026-12-14: "Add log" opens a box to paste console output into, or chooses a `.log` or `.txt` file; "Add HAR" chooses a `.har` file; a log or HAR dropped on Report is added too (a screenshot dropped there still says it goes in Compare). The "Always keep" list is seen and edited in the review, and is called the **safe list** ("Add to safe list", "On your safe list"): "always" read as permanent though one click undoes it. An email row has one "Add to safe list", which asks "This address" or "Everyone at @domain": two buttons side by side looked like the same action. The preview has a tab for each log or HAR, shown redacted as it will be exported, beside report.md |
| The largest log or HAR | Decided 2026-12-14: 2 MB each, a HAR measured once trimmed (every key press redacts the whole report again, at about 45 ms a MB), and a HAR file over 100 MB isn't read at all |
| What the menu's Export does in Report | Decided 2026-12-14, built 2026-12-15: ⌘S exports whichever tab shows, in the desktop app and in a browser; the File menu's item follows the tab ("Export PNG…" in Compare, "Export Report…" in Report) and is off while the tab has nothing to export. Copy (⇧⌘C) stays Compare's. The label is the shell's (`desktop-bridge` skill) |
| How Triage's cluster data fits `Finding` | Decided 2026-12-23: schema version 3 adds an optional `source` block (`kind: 'triage-cluster'`, `signature`, `error`, `affectedTests`), whose text goes through `redactFinding` like any other field. Built in step 14, when Report first uses it; step 12 only keeps to the shape |
| Trace links from local runs | Decided 2026-12-23: a `Finding`'s links stay http(s) only. Triage stores the trace's local path as its own field, separate from the CI run's link, and the dashboard shows it with the command that opens it. A draft links to the CI run when there is one, and to nothing for a local run. A file reference in `Finding` can be added later if it's missed; it would need a new attachment kind and a redaction rule for paths |
| Where a run's commit and id come from | Decided 2026-12-23: `ingest`'s `--commit` and `--run-id`, then the CI environment (`GITHUB_SHA`, `GITHUB_RUN_ID`, `GITHUB_RUN_ATTEMPT`), then local git and a generated id. Section 7.3 has the details |
| When the signature rules change | Decided 2026-12-23: each signature is stored with its algorithm version (`v1:…`) beside the original error and stack, and stored failures are recalculated when the version goes up. The database holds unredacted text, so it stays local and out of git, and everything that leaves it is redacted first |
| Triage and `ci-failure-investigator` | Decided 2026-12-23: both are kept, and Triage is built first. Triage finds flaky tests and groups failures over many runs, with no model; that separate project diagnoses one run with an agent. The parsers and the signature rules stay free of SQLite and the CLI, so it can reuse them |
| SQLite in Triage | Decided 2026-12-23: Node's built-in `node:sqlite`, behind one small storage module, so there's no native dependency. It was a release candidate (stability 1.2) in Node 26 that day, not yet stable, so an API change should touch only that module. A server database (Postgres) would fit only a shared, hosted Triage, which is out of scope. CI machines are wiped after each job, so CI uploads the raw reports and the long-term history is one local database that ingests them |

## 5. Current state of the repo

Snapshot of `main` as of December 15, 2026, after the Electron shell (#35), the redaction engine (step 10, #36), Report's core (step 11(a), #37), the Report tab (step 11(b)1, #39), Report's redactions, attachments and export (steps 11(b)2 and 11(b)3, #40), and the menu's Export following the tab. Check for newer commits before relying on it.

### 5.1 What exists

- **Monorepo (Phase 0 step 1, #3):** npm workspaces (`apps/*`, `packages/*`). The app lives in `apps/desktop` (`@qa-evidence-toolkit/desktop`), moved with `git mv` so history is intact. At the root: `tsconfig.base.json` (shared compiler options) and `tsconfig.json` (project references), one `.oxlintrc.json`, and a `vitest.config.ts` that lists every workspace as a Vitest project.
- **CI (Phase 0 step 2, #4):** `.github/workflows/ci.yml` runs on pull requests and pushes to `main`, in three jobs. The first stops at once if any PDF is tracked ("No stray documents tracked", added in #6), then runs install, lint, typecheck, test with coverage (uploaded as an artifact, a guide and not a gate), build, and a check that `@qa-evidence-toolkit/core` loads in plain Node. The second runs the Playwright suite (step 8), and the third, on macOS, the desktop app's (step 9). Actions are pinned to commit SHAs, and checkout doesn't persist the token. A ruleset on `main` requires a pull request and two checks, `Lint, typecheck, test, build` and `End-to-end (Playwright)`, with the branch up to date. Dependabot runs monthly.
- **Scaffold and tooling:** Vite 8, React 19, TypeScript 7, Tailwind CSS v4 (via `@tailwindcss/vite`), Konva 10 with `react-konva`, Zustand 5, Vitest 5 with Testing Library and jsdom, `@vitest/coverage-v8`, and oxlint.
- **Image intake (#1):** two image slots (labeled Expected and Actual until renamed) accepting clipboard paste, drag-and-drop, and file selection, with helper logic in `apps/desktop/src/lib` (`clipboard`, `dragDrop`, `image`, `useHtmlImage`). Intake rejects a file that isn't an image, can't be decoded, or decodes with a zero width or height (an SVG that declares `width="0"`), and the slot shows the reason whether or not it already holds an image. A paste works anywhere on the page (owner's choice, 2026-12-07), including while a text field such as a slot's label has the focus, as long as the clipboard holds an image and no text: it goes to the active slot, the one the user last pressed (shown with a ring), replacing its image, or else to the first empty slot, preferring one with no image on the way (if the only empty slot is still loading, the newer paste replaces the one on the way). A slot stops being active once an image loads into it by any route, when something outside it is pressed or focused, or on Escape, so two pastes in a row fill Expected and then Actual. A failed load leaves it active, so a retry lands in the same slot. When every slot is full and none is active, a paste does nothing. Keyboard focus doesn't make a slot active: from the keyboard, Clear a slot and paste. The logic is `pasteTarget` and `useSlotPaste` in `src/lib`, with the `activeSlot` store.
- **Resize and layout (#2):** a pure `computeLayout` function (`apps/desktop/src/lib/layout.ts`) with four normalization modes (match height, match width, fit with letterboxing, stretch), an optional `gap` parameter (default 4 px, with no UI control yet), and unit tests. A `ComparisonView` has a normalization selector and a thin `ComparisonCanvas` wrapper that renders the result in Konva.
- **State:** one Zustand store per concern in `apps/desktop/src/store`, kept plain and serializable: `imageSlots`, `layoutMode`, `annotations`, `annotationTool` (the tool and style), `canvasView` (the display scale), `textEditor`, `annotationHistory`, `activeSlot` (the paste target), `slotLabels`, `notice` (the message line), `shortcutsHelp` (the shortcuts panel), `unexportedWork` (what closing asks about), `appView` (which tab shows), `slotLoads` (images on the way, and why one was refused), `report` (the report being written) and `keepList` (the saved safe list). `annotationLayoutSync` keeps annotations on their images as the layout changes.
- **Annotation model (Phase 1 step 5a):** `apps/desktop/src/lib/annotations.ts` defines six annotation kinds (rectangle, ellipse, arrow, freehand, text, numbered marker) as plain data in composite-canvas coordinates, with pure create, move and resize (`transformAnnotation`, matching Konva's Transformer output) functions. The `annotations` store holds the list and the selection.
- **Annotation tools (Phase 1 step 5b):** an `AnnotationLayer` on the Konva stage and an `AnnotationToolbar`. Rectangle, ellipse, arrow and freehand tools draw with a live preview; a numbered marker is placed with a click. Shapes are selected by clicking them with any tool (as in macOS Preview), then moved, resized (Transformer) or deleted (toolbar, Delete or Backspace). The canvas is displayed scaled to fit the page while staying at native resolution. Annotations follow their image when another image is added, replaced, cleared or removed, or the normalization mode changes. The rules are in `.claude/skills/canvas-conventions`.
- **Labels and whole pixels (Phase 1 step 7a):** each image has a label ("Expected" and "Actual" to start), edited in a text field in its slot card and drawn on the canvas in a band above the images, so an export will carry it. The band is there while any loaded image's label has text, and its size follows the images, not the window. `computeLayout` returns whole canvas pixels everywhere. Annotations move with their images when the band appears or goes, without an undo step.
- **Export, copy and the finding stub (Phase 1 steps 7b and 7c):** "Export PNG" (⌘S) downloads the comparison as `comparison-YYYY-MM-DD-HHMM.png` and "Copy image" (⇧⌘C) puts it on the clipboard, at the layout's native size, without resize handles or a shape still being drawn, with an open text edit committed first (`lib/canvasExport.ts`, `store/comparisonExport.ts`). The gap and letterbox areas are white, and the canvas draws in the bundled Inter font (`lib/canvasFont.ts`), loaded before the app renders. `comparisonFindingStub` (`store/comparisonExport.ts`) makes a `Finding` from the comparison, which Report calls ("Start report"); it builds it with the pure `buildFindingStub` (`lib/finding.ts`).
- **Multi-image (Phase 1):** one to four images in a row. "+ Add image" adds "Image 3" and "Image 4", which can be removed again; Expected and Actual always stay. The canvas shows from the first image on, with an empty panel (the size of the first loaded image) for each missing one, and a file dropped on a panel goes to its slot. An export, a copy and the finding stub leave the panels out. `lib/slots.ts` has the slot list and `layoutSlots`, and `computeLayout` takes a list with null for a missing image.
- **UI polish and robustness (Phase 1):** design tokens in `src/index.css` (light and dark, following the system), with shared `Button`, `Select` and icons; a header with the suite's and module's names and one message line (`store/notice.ts`); slots as compact cards with loading and error states; an empty state. A drop or paste that no slot takes is caught and explained (`useStrayIntake`), the shortcuts panel takes the focus and pauses the canvas shortcuts, and an export past the browser's canvas limits is refused with the modes that fit.
- **Desktop app (Phase 1 step 9):** `npm run app` opens Compare as a macOS app (Electron, in `apps/desktop/electron`), with a menu bar, native Save and Open dialogs, and the clipboard. The page runs sandboxed with no network access, and knows the shell only as `window.desktopApp`, so it still runs in a browser unchanged. Not packaged or signed (section 12).
- **Text tool (Phase 1 step 5c):** click to place text (inside a rectangle or an ellipse too, since UI polish; the text stays separate from the shape) and type it in place (an HTML textarea laid over the Stage, matched to the display scale), double-click text to edit it, Enter to commit, Escape to cancel. The editing session is the `textEditor` store. A hint under the editor names the keys (step 6).
- **Undo and redo (Phase 1 step 6):** the `annotationHistory` store records every change to the annotation list (selection isn't a step, 100 steps kept), through ⌘Z / ⇧⌘Z (Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y elsewhere) and toolbar buttons. Layout changes aren't steps: saved steps are re-placed on the new layout. A "?" button (or the ? key) opens a panel listing every canvas shortcut.
- **End-to-end tests (Phase 1 step 8):** Playwright in `apps/desktop/e2e`, run with `npm run e2e` against a production build served on its own port, and as a second CI job. Specs drive the canvas by coordinates through a page object and read the app through `store/testState.ts`, a plain-data reading of the stores that only the e2e build exposes. They cover what jsdom can't: drawing, moving, resizing, text editing, undo and redo, layout sync, a real clipboard paste, mixed-size and retina samples, and an accessibility scan. The label specs compare pixels within one run (`labelPixels`, after `canvasPainted`), and the export spec compares an exported PNG with a screenshot of the canvas, pixel for pixel, at a window wide enough for scale 1. The rules are in the local `canvas-e2e` skill, and the kit's `review-tests`, with `canvas-e2e`'s **Reviewing** checks, audits spec changes.
- **Core (Phase 0 step 3):** `packages/core` (`@qa-evidence-toolkit/core`) holds the shared evidence model: a versioned `Finding` type (`schemaVersion: 2`, which added `summary`) and `validateFinding`, which returns every problem with a path and reads a version 1 finding by upgrading it first. It's source-only (no build step), environment-neutral (no DOM or Node globals), and has its own Vitest project. The desktop app imports it by workspace name (`@qa-evidence-toolkit/core`).
- **Redaction engine (Phase 2 step 10):** `redact(text, { allow, deny })` in `packages/core/src/redaction` returns the redacted text and every match (rule, position, value, placeholder), for Report's preview; `summarizeRedactions` turns the matches into a `Finding`'s `redactions`. Rules (`rules.ts`) cover vendor keys, JWTs, bearer tokens, Authorization and Cookie headers, tokens in URL query strings, passwords in URLs, email addresses, IPv4 and IPv6 addresses, and phone numbers, with the choices in section 4. Redacting twice gives the same result as once, and every rule stays fast on long hostile input. The tests are driven by two tables in `samples.ts`, known secrets and known safe strings. Text only: it can't see a secret inside a screenshot. A HAR file is cut down first by `trimHar` (core), and redaction runs on what's left. `redactTexts` redacts several texts with one numbering.
- **Report's core (Phase 2 step 11(a)):** in `packages/core/src/export`. `redactFinding` redacts every text field of a finding with one numbering and returns a `RedactedFinding` (frozen, and registered so `isRedactedFinding` can tell it from a copy) with every match and the field it was in. `exportMarkdown` (the report, with each image and text attachment as a separate, safely named file) and `exportJson` take only a `RedactedFinding`, by type and at run time. A table-driven test puts every known secret in every field and checks that none reaches an exported file.
- **The Report tab (Phase 2 step 11(b)1):** Compare and Report are tabs in the header (`AppTabs`), and only the one showing is mounted, so Compare's keys, pastes and menu commands can't reach a hidden canvas. "Start report" in Compare's toolbar takes the comparison (`comparisonFindingStub`) to a new report, or into the one already started as "Update report", replacing its screenshots and keeping what was written. Report has the fields on the left and, on the right, the redacted Markdown as text with each placeholder highlighted (`lib/report.ts`, through `redactFinding` and `exportMarkdown`), and Copy Markdown below. The OS and, in a browser, the browser are filled from the machine when a report starts, and "Use this machine" sets them again over what was typed (`lib/environment.ts`; the desktop app reads the real macOS version in its preload). Closing the desktop app asks first while the report has changed since it was started, copied or exported (a value kept or redacted again counts too). Report's empty state offers a blank report, or sends the person to Compare, because the annotated image is drawn from Compare's canvas.
- **Redactions, attachments and export (Phase 2 steps 11(b)2 and 11(b)3):** above the preview, the redaction review lists each value the rules found (`lib/redactionReview.ts`), redacted until it's kept for this report (Keep, kept everywhere in it) or saved to the safe list (`store/keepList.ts`, in `localStorage`: emails, IP addresses and phone numbers, as values or email domains, never a credential). Credentials show shortened, with a button to see them whole, and the review says text in screenshots isn't redacted. "Add log" takes pasted text or a `.log`/`.txt` file, "Add HAR" a `.har` file trimmed by core's `trimHar` (method, URL, status, timings, content types and sizes), and either can be dropped on Report. Export (`lib/reportExport.ts`) draws every image again as a PNG, then writes `report.md` and the attachments: in a folder `report-YYYY-MM-DD-HHMM/` the person names in the desktop app (`desktopApp.saveReport`, checked in the main process), or as one `.zip` in a browser (`fflate`). A Playwright spec goes from an annotated comparison to an exported report and finds none of core's known secrets in any file. ⌘S (Ctrl+S elsewhere) exports whichever tab shows: in the desktop app the File menu's item is named for the tab ("Export PNG…", "Export Report…", through `desktopApp.setMenuState`), and in a browser Report hears the key itself (`useReportKeyboard`). Both copy buttons say "Copied" on themselves for a moment (`CopyButton`, `useCopied`).
- **Tests:** unit and component tests next to the code, written test-first. Run `npm test` for the current count.
- **Agent setup:** a root `CLAUDE.md` describing structure, the TDD workflow, and commands. Shared agent workflows (running the app, driving it in a browser, work steps, CI, dependency upgrades) come from the agent-skills-kit plugins enabled in `.claude/settings.json`, with this repo's facts in `.claude/project-profile.md`. Local skills hold what's specific to this repo: `vite-conventions` (Vite changes), `canvas-conventions` (the canvas and annotation rules), `canvas-check` (checking a canvas change in the browser by hand), `canvas-e2e` (writing and reviewing end-to-end tests, Compare's and Report's), `app-conventions` (everything around the canvas, the Report module included) and `desktop-bridge` (a call between the page and the Electron shell). Audits of another agent's PR use the kit's `kit-dev:audit-pr`, with this repo's lenses in the profile's **Audit** section. Playwright reviews use the kit's `review-tests`. These guides live in `docs/implementation-guides/`.
- **License (#7):** MIT, in `LICENSE` at the root, with `"license": "MIT"` in each workspace `package.json`.
- **Workflow:** feature (`feature/…`) and tooling (`chore/…`) branches, merged by pull request with merge commits.

- **Triage's parsers (Phase 3 step 12(a)):** `packages/triage` (`@qa-evidence-toolkit/triage`), source-only and with no DOM or Node globals. `parseReport` reads JUnit XML or Playwright JSON into one shape: each test with its suite, name, project, outcome (`flaky` included) and every attempt's status, time, errors and trace path. It refuses a file it can't read, with the reason. The sample reports in `fixtures/` came from real Playwright and Vitest runs. Nothing uses the package yet.

### 5.2 What does not exist yet

A packaged and signed desktop app, project save and load, the AI provider interface, and the rest of `packages/triage` (ingest, flake detection, clustering, the CLI and the dashboard).

### 5.3 Conventions to preserve

- `apps/desktop/src/lib/` holds framework-free logic (pure functions and hooks without JSX) and is fully unit tested.
- `apps/desktop/src/store/` holds one Zustand store per concern, with plain serializable state only (data URLs and primitives, never DOM or image handles) so undo, redo, and save or load stay possible.
- `apps/desktop/src/components/` holds React components. Konva-rendering components stay thin (props in, primitives out), and real logic lives in `src/lib`.
- **Konva testing exception:** jsdom has no canvas backend, so mounting a real Konva `Stage` under Vitest fails. Don't add a canvas polyfill just for that. Mock the Konva child when testing a wrapper component, and cover real canvas rendering with Playwright end-to-end checks (see section 11). Still look at rendering changes by eye in a real browser too.
- Workspaces import each other by package name (`@qa-evidence-toolkit/core`), never by relative path. Every new workspace `package.json` sets `"license": "MIT"`.
- Before calling frontend work done: tests green, lint clean, typecheck clean, and the change verified in a real browser (`kit-dev:run-locally`, then `kit-browser:browser-check`).

### 5.4 Differences from the original Splitshot plan

| Original plan | Reality |
| --- | --- |
| ESLint | oxlint |
| Playwright from the start | Added at Phase 1 step 8 (section 11) |
| Standalone Electron app | The Electron shell is in `apps/desktop/electron` (step 9) |
| Splitshot as the whole product | Splitshot is now the Compare module of a three-part suite |

**Keep or rebuild (decided: kept):** the repo was kept and converted in place, then renamed to `qa-evidence-toolkit`. GitHub redirects the old `splitshot` name. That preserved the test-first layout logic, the commit and pull request history that shows the TDD workflow, and the conventions in `CLAUDE.md`.

## 6. Target architecture

The repo is an npm-workspaces monorepo (converted in Phase 0 step 1, #3, using `git mv`, so history, tests, and conventions were preserved). The layout below is the target. `apps/desktop`, `packages/core` and the start of `packages/triage` exist today. `packages/core` started with only a minimal evidence model; extract more into it only when a second consumer needs it. Do not build speculative abstractions.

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
- ✅ **Multi-image comparison (done; required, added by the owner on 2026-12-04):** compare three or more images side by side, for example a Figma mock with an iOS and an Android screenshot of the same screen. This is part of Compare's scope, not optional post-MVP work: Compare isn't complete without it. What it touched:
  - `computeLayout` and the normalization modes generalize from a pair to N cells. Match height and match width extend directly; fit and stretch use one shared cell size.
  - Image slots go from a fixed `'A' | 'B'` to a list, so a slot can be added or removed, with editable labels (Figma, iOS, Android), building on step 7's editable labels.
  - Annotations need no model change: they're stored in whole-canvas coordinates. `reconcileAnnotations` (step 5b) already keeps each annotation on the image that contains it as the layout changes; it generalizes from slots A and B to a list.
  - Show the canvas as soon as one image is loaded, with an empty panel for each missing image, so markup can start before every capture is in.
  - Mixed sizes are the normal case here (a phone screenshot beside a desktop-width mock), so test the layout modes with extreme aspect ratios (see the Compare spec's risks).
  - Open question for the owner: pair-based features (diff mode, the overlay slider) need a rule for which two images they compare, such as a chosen baseline against each of the others.
- **What export needed first (from the 2026-12-07 audit; all done in step 7):**
  - ✅ (7(a)) Labels drawn on the canvas, with space for them in `computeLayout`. They're held per slot (`store/slotLabels.ts`), so they follow the slots when those become a list.
  - ✅ (7(a)) A whole-pixel canvas. Match height and match width used to give fractional sizes (a 1170×2532 phone screenshot beside a 1440×900 one gave a width of 1859.88), and core requires integer image sizes. `computeLayout` now rounds everything.
  - ✅ (7(b)) A way to reach the Konva Stage from outside `ComparisonCanvas`, where the only ref was local (`store/comparisonExport.ts` now holds it).
  - ✅ (7(b)) An export that leaves out what isn't part of the image: the Transformer's handles and an in-progress draft are on the annotation layer, and the background, grey at the time, showed in the gap and letterbox areas (decided: white, on screen and exported). An open text edit is committed first, because text being edited is hidden on the Stage.
  - ✅ (7(b)) Export at exactly the layout's canvas size, not the on-screen size. Scaling the displayed Stage back up isn't enough: its size is floored for display, so the result can be a pixel short (the sample pair gives 1804×559 instead of 1804×560). Export from a Stage at scale 1 or pass the width and height, and assert the PNG's size equals the layout's canvas.
  - ✅ (7(b), Inter, bundled) One font, set explicitly, for everything drawn. Before this, text set Arial and marker numerals set nothing and got Konva's default, also Arial. The risk for pixel checks was the runner: a Linux CI image may not have Arial and would substitute another font, so the font is bundled.
- **Robustness for v1 (from the audit):**
  - ✅ Large captures: four 5K captures load, annotate and export at full size in an end-to-end test, so intake has no limit. An export larger than a browser canvas can be (65,535 px a side, 16,384² in all) is refused with a message.
  - ✅ Drops outside a slot are caught, and so are links; the header says where the file goes.
  - ✅ Accessibility basics: the shortcuts panel takes the focus and the canvas shortcuts pause while it's open. Known limit: the canvas has no keyboard path.
  - A version on the saved shape (annotations, labels, layout mode, gap) before project save and load, so files can be migrated.
  - ✅ The desktop app serves the page from its own protocol (`app://compare/`), so root-absolute URLs work and `base` stays unset.
- **Post-MVP:** pixel diff mode with `pixelmatch`, an overlay slider, metadata stamping, project save and load, and a global capture hotkey (macOS requires the user to grant Screen Recording permission on first use, so plan a first-run prompt).

*Done when:* a user can paste two or more screenshots, annotate them, undo changes, and export or copy a PNG that matches what is on screen, including labels, in both the browser and the Electron app.

### 7.2 Report builder

**Inputs:** the Compare finding stub and annotated image, pasted logs and console output, HAR files, and environment details (OS, browser, app version, build, URL).

**Output:** a structured report in Markdown suitable for Jira and GitHub: title, summary, environment, steps to reproduce, expected versus actual, severity (optional), and attachments. Jira does not accept embedded data URLs, so export attachments as separate files alongside the Markdown and offer "copy image" for pasting directly.

**Behavior**

- Template-based and deterministic, with editable fields and a live Markdown preview.
- **Redaction preview:** show what will be redacted, let the user accept or override each item, and never export unredacted text by accident.
- Environment details can be filled from the machine automatically and edited.

**What the core model needs for this (from the 2026-12-07 audit):**

- ✅ `Finding` has no summary field, though the output above has one. Added as `Finding` version 2 (owner's choice on 2026-12-12: a field, which may be empty; the Markdown falls back to the title).
- ✅ `RedactionRecord` holds a rule id and a count. The preview needs each match (where, what, which rule, accepted or overridden), so the engine returns that list and the record stays the saved summary. `redactFinding` returns the matches with the field each was in; overriding one is `allow` with its value, which leaves that value alone everywhere in the report.
- ✅ Image attachments must be data URLs today. Exporting attachments as separate files needs an exporter that writes them out and references them by name. `exportMarkdown` returns them as files beside the Markdown; the desktop app writes them (step 11(b)).
- ✅ `validateFinding` returns a copy without unknown keys, so a new field must be added to the model before anything relies on it.
- ✅ Text redaction can't see a secret inside a screenshot. Say so next to the redaction preview (see the open decision in section 4).
- HAR files are large and full of cookies and tokens. Settled 2026-12-13 (section 4): only each entry's method, URL, status, timings, and content types and sizes are kept, and redaction runs on those.

**Later:** optional AI drafting (section 9), saved templates per team, and direct Jira or GitHub push.

*Done when:* a Playwright test goes from an annotated comparison to an exported report without leaving the app, no known secret from the sample set appears in any exported file, and the output matches the saved template tests. (The goal for a person is under a minute; the test is what's checked.)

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

**Settled before building (2026-12-23; the decisions are in section 4):**

- **Commit and run id:** JUnit XML has no standard place for either, so `ingest` takes them as options, with the defaults in section 4, and prints the commit it used and where it came from. The run attempt is stored too: re-running a job keeps its run id. On a pull request `GITHUB_SHA` is a temporary merge commit: compare on it, since it's the code that was tested, and store the head commit for display. A local run with uncommitted changes is marked dirty. A dirty run, or one whose commit is unknown (ingested with a warning), never counts for the same-commit rule; its retries still count.
- **Signature version:** stored with each signature. A test pins the fixtures' signatures, so the rules can't change without raising the version.
- **Redaction:** the HTML report, the CI summary and a finding stub are redacted on the way out. CI must not upload the database itself as an artifact.
- **Wording:** "flaky" says how often a test fails, never why. This repo's own export test was flaky because the app was at fault (`0ff5b86`).
- **The new package:** added in step 12(a), following `kit-dev:add-package`: it has its line in the root `tsconfig.json` references, and the plain-Node import check loads it beside core. Its parsers use neither DOM nor Node types (`"types": []`, like core). Step 12(b)'s storage module imports `node:sqlite`, so that part will need Node types.

*Done when:* feeding the sanitized sample result files through the CLI produces correct flake rates and clusters (verified by tests against known answers), and a cluster can be turned into a prefilled bug draft.

## 8. Shared core

**Evidence model (sketch):** a `Finding` holding an id, title, timestamps, environment, steps, expected, actual, optional severity, notes, a list of attachments (screenshot, annotated image, log, HAR, trace link), and a record of redactions applied. Plain serializable data, versioned so saved files can be migrated. Version 2 (step 11(a)) added `summary`, and `validateFinding` upgrades a version 1 finding through a table of one-step migrations. Triage's fields (section 7.3) would be version 3, with its own migration.

**Redaction engine:** deterministic, configurable, and heavily tested. It detects API keys and tokens (bearer tokens, JWTs, common cloud and service key formats), cookies and authorization headers, email addresses, phone numbers, IP addresses, and URLs carrying tokens in query strings. It supports user-defined allow and deny patterns and returns both the redacted text and a list of what changed so the UI can show a preview. State plainly in the docs that redaction reduces risk but cannot guarantee that nothing sensitive remains, and that users should review output.

**Exporters:** Markdown (Jira and GitHub flavored), PNG, and JSON. Markdown and JSON are in core (step 11(a)) and take only a finding returned by `redactFinding`; PNG is Compare's canvas export.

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

   **Order changed on 2026-12-07 (audit):** step 8 now comes before step 7, because step 7's "done when" is a Playwright check. The numbers stay as they were so earlier PR titles remain valid. The order from there was 8(a), 8(b), 7(a), 7(b), 7(c), multi-image, UI polish, 9.

7. ✅ **Done (#27, and 7(b) and 7(c) together in one PR, owner's choice on 2026-12-08).** **Export to PNG and copy to clipboard, plus editable labels;** Compare also emits a finding stub through the core. Section 7.1 lists what export needs first. Three parts:
   - ✅ **7(a) Editable labels on the canvas (done).** Labels become data (a list, one per image), are drawn on the Stage with space reserved by `computeLayout`, and can be edited. The canvas is rounded to whole pixels. *Done when:* the layout tests cover label space and whole-pixel sizes, and a Playwright check sees an edited label on the canvas.
   - ✅ **7(b) Export and copy (done).** A PNG file and a clipboard copy at native size, without selection handles or drafts, with an open text edit committed first, and with one fixed font. *Done when:* exported pixels match the screen in a Playwright check, including annotations and labels, and the copied image pastes as an image.
   - ✅ **7(c) Finding stub (done).** Build a whole `Finding` (id, title, timestamps, the screenshots and the annotated image) from the comparison. *Done when:* the stub validates against the core model, for every normalization mode.
     Settled with the owner for 7(b): the gap and letterbox areas are white on screen and in the image; everything on the canvas is drawn in Inter, bundled (`@fontsource/inter`, OFL) and loaded before the first draw; "Export PNG" and "Copy image" sit in the annotation toolbar, with ⌘S and ⇧⌘C (Ctrl+S and Ctrl+Shift+C elsewhere); the file is named `comparison-YYYY-MM-DD-HHMM.png`. The stub is built (`comparisonFindingStub`) but nothing in the UI calls it until Report (step 11).

   Settled from step 3's review: intake rejects an image that decodes with a zero width or height, so a 0×0 attachment can't reach the stub. In Chrome that's an SVG declaring `width="0"` or `height="0"`; one with no size at all loads as 300×150.
8. ✅ **Done.** **Add Playwright** for the web build and write the first end-to-end tests for what exists (load or paste two images, annotate, undo), then extend them with each part of step 7. Two parts:
   - ✅ **8(a) Groundwork, before any spec.** Every later spec builds on these (section 11, "Testability groundwork"):
     - a documented, test-only way to read canvas state (annotations, selection, stage size, display scale), so specs don't reach into Konva's internals or the `window.Konva` global
     - stable handles (a role and name, or a test id) on the toolbar controls and the canvas container
     - shared canvas helpers that turn canvas coordinates into screen coordinates and draw, drag and resize by them, written up as a local canvas e2e skill (kit candidate KC-23)
     - the reference pairs from section 11

     *Done when:* one spec loads the sample pair, draws a rectangle through the helpers, and reads it back through the test-only state.
   - ✅ **8(b) The first specs.** Cover what jsdom can't reach: the wiring in the two Konva components (pressing, dragging and resizing a shape, double-click to edit text, the display scale), that `main.tsx` starts layout sync and history, and a real paste (grant the clipboard permission and write an image to the clipboard, instead of a synthetic event). Add an automated accessibility scan of the page, and run one smoke spec against the production build (`vite preview`), which is what Electron will load.

   *Done when:* they run in CI, upload a trace when one fails, and failing one on purpose fails the check.
9. ✅ **Done.** **Add the Electron shell** with native dialogs and clipboard. Settle where it lives first (section 4), and make asset URLs relative (section 7.1; not needed in the end, because the page is served from its own protocol). *Done when:* the app runs as a macOS desktop app and a Playwright Electron smoke test passes on a macOS runner.

- ✅ **Done. Multi-image comparison (owner-added, required; scheduled after step 7(c) and before step 9).** Three or more images, such as Figma, iOS and Android; see section 7.1. It's left unnumbered so existing step numbers and PR titles stay valid; name its PRs "Phase 1, multi-image". What it changes, from the audit: the slot id type and store (`'A' | 'B'`), `computeLayout`'s signature and its `a` and `b` results, the placement logic that keeps annotations on their image, the canvas component, and the four places that wait for both images before drawing anything. Two parts:
  - **(a)** Show the canvas with one image loaded and an empty panel for each missing one. This is useful on its own and removes the "both images" assumption first.
  - **(b)** Slots, layout and placement as lists, with slots added and removed.

  Both parts shipped in one PR (the owner's choice on 2026-12-09), so the list-shaped code was written once. Settled then: up to four images, with Expected and Actual always there; an empty panel has the size of the first loaded image and the slot's prompt; removing a slot drops the annotations on its image; exports, copies and the finding stub leave empty panels out.

  *Done when:* three images of mixed sizes can be compared, annotated and exported in every normalization mode, annotations stay on their image when a slot is added, removed or replaced, and the layout tests include extreme aspect ratios.
- ✅ **Done. UI polish for Compare (owner-added on 2026-12-07; scheduled after multi-image and before step 9).** A pass over how the app looks and feels, once its features and layout have stopped moving: restyling earlier means doing it twice, and it should land before the Electron shell and long before the screenshots and demo video in step 15. It's unnumbered for the same reason multi-image is; name its PRs "Phase 1, UI polish". The look is the owner's decision (section 4), so start from a reference and a short written direction, not from code. Scope:
  - one set of design tokens (color, spacing, type, radius) in Tailwind's theme, used everywhere, in place of one-off classes
  - the slots, toolbar and canvas frame: hierarchy, spacing, icons for the tools, hover, focus and disabled states, the empty state before any image is loaded
  - feedback: loading and error states, and what happens when a paste has nowhere to go
  - the export status line: at 1440px it wraps the toolbar and moves the canvas down. Also whether an export should say that it left out markup drawn on an empty panel (open since multi-image)
  - the label field in the slot card: its longest length and whether it shows a counter (open decision in section 4)
  - a visible keyboard focus everywhere, and text and control contrast that passes the accessibility scan
  - light and dark themes, if the owner wants both
  - the app's name, page title and icon

  Exported images must not change: the export pixel check from step 7(b) guards that. *Done when:* the owner approves it by eye at the supported window sizes, the accessibility scan passes, and no end-to-end spec had to change its assertions (only its handles, if any moved).

  Settled on 2026-12-10: the look in section 4; an export says when it left out markup drawn on an empty panel; a paste with nowhere to go says what to do. The one assertion that changed is the page title, with the app's name. Shipped with the robustness items below, in one PR (the owner's choice).
- ✅ **Done, with UI polish. Before Compare counts as complete:** the robustness items in section 7.1 (a size limit or proof for large captures, the drop guard, the accessibility basics) are each done or recorded as a known limit in the README.

**Phase 2: Report**

10. ✅ **Done.** Redaction engine in the core, test-first, with a large set of known secret samples. It returns the redacted text and every match (section 7.2). *Done when:* every sample in a committed set of known secrets is caught, every string in a committed set of known safe strings comes back unchanged, both sets are table-driven so adding a case is one line, and redacting twice gives the same result as once.
11. ✅ **Done.** Report module UI: editable fields, Markdown preview, redaction preview, environment auto-fill, and export, built on the design tokens from Compare's UI polish so the two modules look like one app. Make the model changes section 7.2 lists first (as `Finding` version 2, with a migration). *Done when:* the end-to-end flow from Compare to an exported report passes a Playwright test, and no exporter can be reached with unredacted text (section 11). Two parts (owner's choice on 2026-12-12):
   - ✅ **11(a) Report's core (done).** In `packages/core`, test-first: `Finding` version 2 with `summary` and a migration from version 1; `redactTexts` (one numbering across a report's fields); `redactFinding`, the only way to a `RedactedFinding`; and the Markdown and JSON exporters, which take nothing else. This settles the second half of the "done when" in core: an exporter can't be reached with unredacted text, by type or at run time.
   - ✅ **11(b) The Report UI (done).** The screen, the redaction preview, environment auto-fill, writing the files, and the Playwright flow from Compare to an exported report. Settled with the owner on 2026-12-13 (section 4): the layout, the HAR fields, the template, images, export, and the preview. Three PRs, one at a time (owner's choice):
     - ✅ **11(b)1 The Report tab (done).** Compare and Report tabs in the header; the fields (title, summary, severity, environment, steps, expected, actual, notes, attachments); "Start report" in Compare, which carries the comparison across; environment auto-fill; the live preview; Copy Markdown.
     - ✅ **11(b)2 Redactions and attachments (done, with 11(b)3 in one PR at the owner's invitation to batch).** The redaction review (keep or redact each match, with the count beside Export), and the saved "Always keep" list (section 4; named the safe list in the app); adding logs and HARs, the HAR trimmed first; images re-encoded as PNG; the note that screenshots aren't redacted.
     - ✅ **11(b)3 Export (done).** Writing the report and its files, and the Playwright flow from Compare to an exported report (`e2e/reportExport.spec.ts`, and the folder in `e2e-desktop`).

**Phase 3: Triage**

12. `packages/triage`: parsers for JUnit XML and Playwright JSON, SQLite ingest, flake detection, and signature clustering, all test-first against fixtures. Its decisions are in sections 4 and 7.3. Three PRs, one at a time: (a) ✅ the package and both parsers; (b) SQLite ingest and flake detection; (c) signatures and clustering. *Done when:* fixtures yield exactly the expected flake rates and clusters, and the package passes lint, typecheck, tests and the plain-Node import check in CI.
13. CLI commands, the HTML dashboard, and a GitHub Actions summary output. *Done when:* the CLI runs in this repo's own CI against sample results, and against this repo's own Playwright results.

**Phase 4: integration**

14. Triage cluster to a prefilled Report draft; Report attaches Compare images. *Done when:* the full capture, document, diagnose demo works end to end.

- **Not scheduled: the AI layer (section 9).** No step above builds the provider interface, key storage, demo mode or guardrails. v1 is complete without it. If the owner wants it, add it here as its own step (see the open decision in section 4).

**Phase 5: portfolio polish**

15. A last look-and-feel pass across Compare, Report and the Triage dashboard for consistency (same tokens, same states), then the README with a two-minute story, screenshots or GIFs, a demo video, sample data, CI badges, and a clone-and-run command (for example `npm install && npm run app`).
16. A "how this was tested" write-up per module, published as case studies on the portfolio website.

**Phase 6: separate, smaller repos (after the suite)**

17. MCP setup doctor (Appendix A).
18. LLM eval harness (Appendix B), if the owner wants to position toward testing AI products.

## 11. Test strategy

- **Unit and integration (Vitest and Testing Library):** TDD by default for everything in `src/lib`, stores, the core package, and triage. Keep the existing pattern of tests next to code.
- **End-to-end (Playwright):** covers what jsdom cannot, including real canvas rendering and export fidelity (pixel comparisons of exported images), the paste and drag flows, and the full Compare to Report flow. The Electron app has its own Playwright specs (`apps/desktop/e2e-desktop`, step 9), through Playwright's Electron support.
- **What only end-to-end tests can reach (2026-12-07 audit; covered at step 8):** `ComparisonCanvas` and `AnnotationLayer` hold behavior with no unit test: the 75% height rule and whole-pixel Stage size, turning a Konva event into a press, the window pointer-move handler, drag end and transform end writing to the store, and hiding text while it's edited. The specs now exercise each of these, and that `main.tsx` starts layout sync and history: removing either call, or a drag-end or double-click handler, fails a spec. Still move what's pure into `src/lib` when a step touches it.
- **Testability groundwork (step 8):** the first three are step 8(a), built before the first spec because each later spec depends on them; the last three are part of step 8(b).
  - *Test-only canvas state (8(a)).* Browser checks used to read `window.Konva.stages[0]` and Konva node internals, which a bundling change or a Konva upgrade can break. Done for the e2e specs: `store/testState.ts` is the documented reader, exposed only by the e2e build. Manual browser checks (the `canvas-check` skill) still read Konva directly.
  - *Stable handles (8(a)).* The slots had test ids and a role with a name; the toolbar and canvas container now have the same, so specs never depend on class names. This is also what lets the UI polish pass restyle freely.
  - *Canvas helpers (8(a)).* Konva shapes aren't in the accessibility tree. Shared helpers convert canvas coordinates to screen coordinates and drive the mouse by them, and assert on the test-only state plus a screenshot.
  - *Real clipboard (8(b)).* Drive paste and copy through the browser's clipboard with the permission granted, not synthetic events, so step 7(b)'s copy can be checked the same way.
  - *Accessibility scan (8(b)).* Lint sees static markup only. A scan of the running page catches focus, naming and contrast problems, and is the check the UI polish pass must keep green.
  - *Production-build smoke (8(b)).* One spec against `vite preview`, since the dev server and the built bundle can differ.
- **Reference pairs:** `apps/desktop/fixtures` holds the original pair plus the ones `generate.mjs` draws: a phone beside a desktop capture, large retina captures, and a set of three for multi-image. Add to the generator, never by hand, so every sample stays synthetic and reproducible.
- **A test must be able to fail.** The audit found tests that passed with the code under them removed (the stretch default, `App` without its comparison view). Give a new test that passes before its code exists a mutation check, as `kit-dev:work-step` and `kit-testing:review-tests` describe.
- **Redaction tests:** table-driven tests with known secret samples and known safe strings, plus a check that nothing unredacted reaches an exporter or the AI provider interface.
- **Triage tests:** sanitized fixture result files with hand-computed expected flake rates and clusters.
- **CI:** GitHub Actions on pull requests and `main`, with a macOS runner for the desktop smoke test, coverage reports uploaded as artifacts (a guide, not a hard threshold), and status badges in the README.
- **CI checks to add, and when (2026-12-07 audit):**
  - ✅ Done on 2026-12-07, in repo settings: Dependabot alerts and security updates are on, and so is CodeQL default setup. CodeQL isn't a required check; add it to the `main` ruleset only once it has run cleanly for a while.
  - ✅ Done on 2026-12-07, in lint: the `jsx-a11y` and `vitest` plugins (accessibility, no focused tests, every test asserts), `no-restricted-imports` patterns that enforce "import other workspaces by name" (any relative path through `packages/` or `apps/`, or up and into another directory's `src`; a file outside `src`, such as an e2e spec, can still import its own workspace's `../src/...`; `tsc` doesn't catch these), and warnings now fail the lint.
  - ✅ Step 8: a Playwright job, with the report and traces uploaded, including the accessibility scan. Every spec runs against the production build, so the smoke spec (`e2e/smoke.spec.ts`) needs no build or job of its own. The job is a required check in the `main` ruleset (added 2026-12-07).
  - ✅ Step 9: a macOS job for the Electron tests ("Desktop app (macOS)"), not required until it's stable.
  - Step 12: the plain-Node import check for each package Node loads, not only core.
  - Step 13: the Triage CLI on this repo's own results.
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
- **Electron on macOS:** clipboard images work (tested at step 9). Screen Recording permission for capture hotkeys, and signing and notarization, still need early verification. When packaging, turn off the Electron fuses the app doesn't need.
- **Tooling drift:** the repo is on very recent major versions (for example Vite 8 and TypeScript 7); confirm library compatibility before adding dependencies.
- **Large images:** captures are held as base64 data URLs in memory with no size limit, decoded more than once, and carried by every saved project. Export is tested with four 5K captures; test again before save and load.
- **Screenshots can show secrets:** text redaction doesn't see inside an image. Say so wherever redaction is described.
- **A plan that drifts from the code:** an audit found this document's own status sections stale. Update sections 5 and 10 in the PR that changes what they describe, and audit the docs against the code at the end of each phase.
- **Data confidentiality:** never use real company screenshots, logs, or test results in fixtures, demos, or screenshots.

## 14. Out of scope for now

Hosted or multi-user versions, Windows and Linux builds, direct Jira or GitHub issue creation, AI features that require a project-owned key, and test execution (Triage only reads results).

## Appendix A: MCP setup doctor (separate repo, outline)

A small CLI that lets a QA engineer define their MCP servers once and generate correct configuration for each AI client (for example Claude, VS Code, and Cursor), whose config formats and locations differ. It health-checks each server (connect, list tools, run a safe smoke call), flags missing environment variables, version drift, and risky permissions (for example write-capable tools), and ships QA-focused presets such as a browser automation server. The existing MCP Inspector already helps debug a single server, so the value here is multi-client config generation, QA presets, and safety checks. Same standards: TDD, CI, and a testing write-up.

## Appendix B: LLM eval harness (separate repo, outline)

A local tool for testing AI-powered features: define golden cases and rubrics, run them against one or more models or prompt versions, score the results, and diff runs to catch regressions. It positions the owner toward testing AI products. Scope in detail only if the owner decides to pursue it.
