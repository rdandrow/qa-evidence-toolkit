# QA Evidence Toolkit

A suite of QA tools (Compare, Report, Triage) in an npm-workspaces monorepo. Compare is the
Splitshot A/B screenshot tool in `apps/desktop`. Build order: section 10 of the suite handoff
(`~/Documents/QA Evidence Kit Suite Scoping and Implementation Handoff.pdf`); product detail for
Compare: `~/Documents/Splitshot A B Screenshot Comparison Tool.pdf`.

## Stack

Vite + React 19 + TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), Konva/`react-konva` for
the canvas, Zustand for state, Vitest + Testing Library for tests, oxlint for linting.

## Repo layout

- `apps/desktop/` — `@qa-evidence-toolkit/desktop`: the React UI (Compare now, Report later);
  Electron shell to come. Its `vite.config.ts` is also its Vitest project config.
- `packages/*` — shared workspaces (`core`, `triage`), added as the phase plan reaches them.
  Packages import each other by workspace name (`@qa-evidence-toolkit/core`), never by relative
  path.
- Root: `vitest.config.ts` (lists every workspace as a Vitest project), `tsconfig.base.json`
  (shared compiler options), `tsconfig.json` (project references), `.oxlintrc.json` (one lint
  config for the whole repo).

## Project structure (inside `apps/desktop`)

- `src/lib/` — framework-free logic (pure functions, hooks with no JSX). Fully unit tested.
- `src/store/` — one Zustand store per concern (`imageSlots`, `layoutMode`, ...). State must
  stay plain/serializable (data URLs, primitives) — no `HTMLImageElement`/DOM handles in a
  store, so undo/redo and project save/load stay possible later.
- `src/components/` — React components. Keep Konva-rendering components thin (props in,
  primitives out); put any real logic in `src/lib` where it's unit-testable.

## TDD workflow

Write the failing test first, confirm it fails for the expected reason, then implement until
it passes. This applies by default to everything in `src/lib` and `src/store`.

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
- Verify the actual canvas rendering by eye using the `run-app` skill in a real browser.

## Commands (run from the repo root)

- `npm run dev` — Vite dev server for the desktop app
- `npm test` — `vitest run` across all workspaces; `npm run test:watch` for watch mode;
  `npm run coverage` for a v8 coverage report
- `npm run lint` — oxlint over the whole repo
- `npm run typecheck` — `tsc -b` over every project reference
- `npm run build` — typecheck everything (`tsc -b`), then build every workspace with a `build` script
- Per-workspace: `npm run <script> -w @qa-evidence-toolkit/desktop`

CI (`.github/workflows/ci.yml`) runs `npm ci`, lint, typecheck, `npm run coverage`, and build on
every pull request and on pushes to `main`, using the Node version in `.nvmrc`. Coverage is
uploaded as an artifact; it's a guide, not a gate. Keep CI green: run the same commands locally
before pushing.

Before calling frontend work done: tests green, lint clean, typecheck clean, and the change
verified in-browser via the `run-app` skill.

## Vite conventions

See the `vite-conventions` skill before touching `vite.config.ts`, env vars, asset imports, or
build/plugin setup.
