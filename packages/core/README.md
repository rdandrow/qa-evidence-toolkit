# `@qa-evidence-toolkit/core`

The shared evidence model for the QA Evidence Toolkit (suite handoff, section 8). Compare,
Report, and Triage all read and write a `Finding`.

## What's here

- **`Finding`**: a versioned (`schemaVersion: 1`), plain, JSON-serializable bug-evidence
  record: id, title, ISO 8601 timestamps, environment (`os`, `browser`, `appVersion`, `build`,
  `url`), steps, expected, actual, optional severity, notes, attachments (`screenshot`,
  `annotated-image`, `log`, `har`, `trace-link`), and the redactions applied.
- **`validateFinding(input: unknown)`**: checks untrusted input, such as a saved file or
  another module's output. It returns `{ ok: true, finding }` or `{ ok: false, errors }`, with
  every problem listed and each one given a path such as `attachments[0].url`. On success the
  finding is a fresh copy with only the known fields: unknown keys are dropped, and changing
  it never changes the input. Only plain JSON objects pass (not a `Map`, `Date`, or class
  instance), and timestamps must be real calendar date-times (no Feb 31, no `24:00`).

The redaction engine, exporters, and AI provider interface will land here when the phase plan
reaches them, and only once a second consumer needs them.

## Conventions

- **Source-only package.** `exports` points at `src/index.ts`, and consumers (Vite, Vitest,
  `tsc` with bundler resolution) compile it themselves, so there's no build step. Import it by
  workspace name (`@qa-evidence-toolkit/core`), never by relative path.
- **Environment-neutral.** No DOM or Node globals (`tsconfig` has `lib: ES2023` and
  `types: []`), so the same code runs in the browser, in Electron, and in the Triage CLI.
- **Loadable by plain Node.** Relative imports inside core include the `.ts` extension
  (`./finding.ts`), because Node's type stripping doesn't resolve extensionless paths the way
  Vite does. `npm run check:node-import` (also a CI step) proves it.
- **Changing the shape:** bump `FINDING_SCHEMA_VERSION` and add a migration. Never change what
  an existing version means.
- **Test-first.** Tests sit next to the code. `vitest.config.ts` is this package's Vitest
  project (node environment, `test.name: 'core'`). Run them with `npx vitest run --project core`
  or `npm test -w @qa-evidence-toolkit/core`.
