# QA Evidence Toolkit

A suite of QA tools (Compare, Report, Triage) in an npm-workspaces monorepo. Compare is the
Splitshot A/B screenshot tool in `apps/desktop`. Build order: section 10 of the suite handoff
("QA Evidence Kit Suite Scoping and Implementation Handoff"). Product detail for Compare: the
"Splitshot A B Screenshot Comparison Tool" spec. Both are in
`docs/implementation-guides/` (`suite-handoff.md`, `compare-spec.md`). How to use them is in
`.claude/project-profile.md` → Plan.

## Skills: load before acting

Shared workflows come from the [agent-skills-kit](https://github.com/rdandrow/agent-skills-kit)
plugins (enabled in `.claude/settings.json`). This repo's facts for them (commands, port,
plan source, PR body, CI) live in `.claude/project-profile.md`.

- `kit-dev:work-step`: the next step of the suite handoff's section 10 build order, a fix, or a feature.
  Every change to how the app behaves goes through it, however small (a one-line rule, a changed
  default): load it before the first edit.
- `kit-dev:run-locally`: start the desktop app's dev server, confirm it's serving, and stop it.
- `kit-browser:browser-check`: drive the app in a browser to verify UI and canvas changes.
- `kit-testing:review-tests`: after `/code-review`, on any branch that changes tests.
- `kit-ci:ci-github-actions` / `kit-ci:watch-pr-ci`: CI changes, and watching PR checks.
- `kit-ci:dependency-upgrades`: dependency PRs and audit fixes.
- `kit-dev:wrap-up`: end of a session: clean up, record lessons, hand off.
- `kit-agents:delegate`: when answering means reading across many files or docs (an audit, mapping tests to requirements, checking official docs). Load it first: it picks the read-only sub-agent and must be followed to verify every finding before acting. Always call those agents by their full `kit-agents:` names.
- `kit-dev:audit-pr`: when asked to audit a PR or branch another agent
  wrote. Load it first: the lenses to look through, reproduce before fixing, fixes on the
  audited branch, and the report's form. This repo's lenses and probes: the profile's **Audit**.
- `canvas-check` (local): verify a canvas, annotation, or toolbar change in the browser by
  Konva numbers and screenshots (the Compare version of `browser-check`).
- `canvas-e2e` (local): before adding or changing a Playwright spec (Compare or Report), a page object, e2e helpers,
  or `store/testState.ts` (this repo's test state, helpers, samples, mutation table, and traps).
  Load `kit-testing:playwright-e2e` first. To review e2e changes, run `kit-testing:review-tests`
  (it reads its e2e checklist for Playwright specs) with `canvas-e2e`'s **Reviewing** checks.
- `vite-conventions` (local): before touching `vite.config.ts`, env vars, assets, or plugins.
- `desktop-bridge` (local): before adding or changing a call between the page and the Electron
  shell (`window.desktopApp`): its shape, the main process's checks, the wiring, the test fake,
  and the desktop e2e.
- `canvas-conventions` (local): before changing the Compare canvas, annotations, tools, or
  their stores (coordinates and display scale, sizes, Preview-style selection, undo/redo,
  the shortcuts list, Transformer).
- `app-conventions` (local): before changing anything around the canvas: `App`, the header and
  module tabs, a view's menu or paste handling, the close check, forms, or the Report module
  and its stores (the redaction gate, the preview, environment auto-fill, copy and export).

## Stack

Vite + React 19 + TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), Konva/`react-konva` for
the canvas, Zustand for state, `fflate` for the report's `.zip`, Vitest + Testing Library for tests,
oxlint for linting.

## Repo layout

- `apps/desktop/` — `@qa-evidence-toolkit/desktop`: the React UI (Compare and Report, as tabs);
  and the Electron shell that makes it a macOS app (see **Desktop shell**). Its `vite.config.ts` is also its Vitest project config.
- `packages/core/` — `@qa-evidence-toolkit/core`: the shared evidence model (`Finding`,
  `validateFinding`), the redaction engine (`redact`), HAR trimming (`trimHar`), and the
  exporters, which take only a finding from `redactFinding`. Source-only (no build step) and environment-neutral (no DOM or Node
  globals). See its README.
- `packages/triage/` — `@qa-evidence-toolkit/triage`: reads CI test reports. So far the parsers for
  JUnit XML and Playwright JSON, source-only and environment-neutral like core. Its sample reports
  in `fixtures/` come from real runs. See its README.
- `packages/*` — more shared workspaces are added as the phase plan reaches them.
  Packages import each other by workspace name (`@qa-evidence-toolkit/core`), never by relative
  path.
- `apps/desktop/fixtures/`: synthetic sample screenshots, safe for a public repo, for browser
  checks and e2e tests: the original pair (`expected.png`, `actual.png`) and the ones
  `generate.mjs` draws (a phone beside a desktop capture, large retina captures, a set of three).
- `apps/desktop/e2e/`: Playwright end-to-end tests (`playwright.config.ts` beside it). They run
  against a production build and read the app through `src/store/testState.ts`.
- `apps/desktop/e2e-desktop/`: Playwright tests of the Electron app itself (`playwright.desktop.config.ts`),
  sharing `e2e/`'s page objects and samples.
- Root: `.mcp.json` (the project's Playwright MCP server, for browser checks), `vitest.config.ts` (lists every workspace as a Vitest project), `tsconfig.base.json`
  (shared compiler options), `tsconfig.json` (project references), `.oxlintrc.json` (one lint
  config for the whole repo).

## Project structure (inside `apps/desktop`)

- `src/lib/` — framework-free logic (pure functions, hooks with no JSX). Fully unit tested.
  Geometry that can be scaled by a negative factor (a flip) must normalize `-0` to `0`
  (see `clean` in `lib/annotations.ts`): `toEqual` treats them as different, and JSON
  silently writes `-0` as `0`, so un-normalized data stops comparing equal after a save
  and load or an undo snapshot.
- `src/store/` — one Zustand store per concern (`imageSlots`, `layoutMode`, `annotations`,
  ...). State must stay plain/serializable (data URLs, primitives) — no
  `HTMLImageElement`/DOM handles in a store, so undo/redo and project save/load stay
  possible later. An action that changes nothing (an unknown id, a repeated value) must
  return the `state` object itself from `set((state) => ...)`: Zustand notifies every
  subscriber unless the returned value is identical, so even `{}` re-renders and would
  record a no-op in undo history. Test it with a `subscribe` spy, not by comparing state
  objects.
- `src/index.css` — the design tokens, light and dark. Style with their names (`bg-surface`,
  `text-ink-muted`, `h-control`), never a Tailwind palette color, and use `Button`, `Select`
  and `icons.tsx` for controls. The canvas isn't themed: it's the exported image.
- `src/components/` — React components. Keep Konva-rendering components thin (props in,
  primitives out); put any real logic in `src/lib` where it's unit-testable.

## Desktop shell (`apps/desktop/electron`)

- `main.ts` only wires Electron up. The rules are in the modules beside it (`appFiles`,
  `security`, `menu`, `files`), which don't import Electron at run time and are unit tested.
  The wiring is covered by `e2e-desktop`.
- **Nothing under `src` imports Electron.** The page reaches the desktop app only through
  `window.desktopApp` (`src/lib/desktopApp.ts`), which a browser doesn't have: everything must
  still work there. Something new from the shell is one more narrow call on that object, with
  its arguments checked in the main process.
- The page is served from `app://compare/`, with a content security policy that allows no
  network and no inline script or style. Keep the sandbox, context isolation, and the checks on
  who's calling, and don't loosen the policy to make something work.
- **The menu owns its shortcuts.** Whether macOS gives a key to the menu or to the page first
  isn't documented, so in the desktop app the page ignores the keys the menu lists, and the menu
  sends a command instead (`useMenuCommands`). A new shortcut with a menu item goes in `menu.ts`,
  in `useAnnotationKeyboard` for browsers (`useReportKeyboard` for Report's), and in
  `lib/shortcuts.ts`. What the menu shows of the page's state (File > Export named for the tab,
  what's greyed out) comes from one call, `setMenuState`, read by `menuItemStates` in `menu.ts`.
- Closing asks first while there's work that wasn't exported or copied (`store/unexportedWork.ts`).
  Anything new that an export shows belongs in its `currentWork()`.
- Electron carries its own Node (24 in Electron 45), older than `.nvmrc`'s: `electron/` code
  must run on that one.

## TDD workflow

Write the failing test first, confirm it fails for the expected reason, then implement until
it passes. This applies by default to everything in `src/lib`, `src/store`, and `packages/*`.

**Konva/canvas exception:** jsdom has no canvas backend installed (no `canvas` /
`@napi-rs/canvas`), so mounting a real `<Stage>` under Vitest throws
(`HTMLCanvasElement.getContext` isn't implemented). Don't add one just to make Konva
components testable — it matches the project's own testing-approach doc, which scopes
automated tests to the resize/layout function and state logic and leaves rendering fidelity to
manual checks. Instead:
- Keep the Konva-rendering component (e.g. `ComparisonCanvas`) a thin wrapper with no branching
  logic of its own — the logic it calls (`computeLayout`, stores, hooks) is unit tested
  directly.
- Test a component that *wraps* a Konva component by mocking the child
  (`vi.mock('./ComparisonCanvas', ...)`) so plain-DOM siblings (selects, labels) stay testable
  with Testing Library.
- Verify the actual canvas rendering by eye in a real browser (`kit-dev:run-locally`, then
  `kit-browser:browser-check`).

## Commands (run from the repo root)

- `npm run dev` — Vite dev server for the desktop app
- `npm test` — `vitest run` across all workspaces; `npm run test:watch` for watch mode;
  `npm run coverage` for a v8 coverage report
- `npm run lint` — oxlint over the whole repo; warnings fail, and so does a suppression comment
  that no longer suppresses anything. Besides the React and TypeScript rules it checks
  accessibility (`jsx-a11y`), tests (`vitest`: no focused tests, every test asserts), and that
  workspaces aren't imported by relative path. Fix the code rather than suppress; a suppression
  names the rule, covers one line, and says why
- `npm run typecheck` — `tsc -b` over every project reference
- `npm run build` — typecheck everything (`tsc -b`), then build every workspace with a `build` script
- `npm run check:node-import` — prove `@qa-evidence-toolkit/core` and `@qa-evidence-toolkit/triage` load in plain Node (CI step)
- `npm run app` — build everything and open the macOS desktop app
- `npm run e2e:desktop` — Playwright against the Electron app (`npm run electron:install` first on
  a new machine). A spec tagged `@clipboard` replaces what's on the Mac's clipboard, so it runs
  only in CI, or with `CI=1`
- `npm run e2e` — Playwright against a production build of the desktop app, served on port 4317
  (`npm run e2e:install` once, for the browser). Load `kit-testing:playwright-e2e` and the local
  `canvas-e2e` skill before writing a spec, and run `kit-testing:review-tests` with
  `canvas-e2e`'s **Reviewing** checks on any branch that adds or changes one
- Per-workspace: `npm run <script> -w @qa-evidence-toolkit/desktop`

CI (`.github/workflows/ci.yml`) runs `npm ci`, lint, typecheck, `npm run coverage`, build, and
`npm run check:node-import` (after failing fast if a PDF is tracked), and in a second job the
Playwright suite (`npm run e2e`), and in a third, on macOS, the desktop app's (`npm run e2e:desktop`), on
every pull request and on pushes to `main`, using the Node version in `.nvmrc`. Coverage is
uploaded as an artifact; it's a guide, not a gate. Keep CI green: run the same commands locally
before pushing.

Before calling frontend work done: tests green, lint clean, typecheck clean, the change
verified in-browser (`kit-dev:run-locally` + `kit-browser:browser-check`, through the
Playwright MCP server in `.mcp.json`), and the owner has confirmed it by eye. The browser
tools are an extra check, not a substitute: leave the dev server running, and list what to
look at, before asking to open the PR.

## Vite conventions

See the `vite-conventions` skill before touching `vite.config.ts`, env vars, asset imports, or
build/plugin setup.
