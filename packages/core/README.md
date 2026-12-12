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

- **`redact(text, options?)`**: the redaction engine (suite handoff, section 8). It returns
  `{ text, matches }`: the text with each secret replaced by a placeholder such as
  `[REDACTED:email-1]` (the same value always gets the same number), and every match with its
  rule, its position in the original text, the value, and the placeholder, so a preview can show
  each one. `allow` lists values to leave alone (a string must equal the value, a pattern is
  tested against it); `deny` adds text to redact, labelled `custom`. `summarizeRedactions`
  turns the matches into a `Finding`'s `redactions`.
- **`BUILT_IN_RULES`**: what `redact` looks for, in priority order (`src/redaction/rules.ts`):
  AWS, GitHub, Stripe, Slack, Google, OpenAI and Anthropic keys by their prefixes, JWTs, bearer
  tokens, Authorization and Cookie headers, tokens in URL query strings, passwords in URLs
  (`postgres://user:password@host`), email addresses, IPv4
  and IPv6 addresses (not loopback), and phone numbers in strict formats.

**Redaction reduces risk; it can't guarantee that nothing sensitive remains.** It finds the
formats above and nothing else, it reads text only (a secret in a screenshot stays), and
whoever shares the output should still read it.

Exporters and the AI provider interface will land here when the phase plan reaches them, and
only once a second consumer needs them.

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
- **Redaction rules.** A rule starts with a lookbehind on its own characters or with fixed
  text, so it can start only at the beginning of a run: that keeps matching linear on long
  logs, and lets a secret be any length (a capped one would leave its tail showing).
  Separators are spaces and tabs, never `\s`, so a header name never takes the next line. The
  rules read each placeholder already in the text as `0xx…x`, which their lookarounds treat
  like the secret it replaced, and a match that reaches into one is dropped (a header value is
  cut down to the stretches around it instead): that's what makes redacting twice give the
  same result as once. A seeded fuzz test checks it on mixed samples. To add a rule or a case, add a line to `SECRET_SAMPLES` or `SAFE_STRINGS` in
  `src/redaction/samples.ts`; a sample shaped like a real vendor key is joined from parts
  (`join`), because the repo is public and GitHub's secret scanning reads it.
- **Test-first.** Tests sit next to the code. `vitest.config.ts` is this package's Vitest
  project (node environment, `test.name: 'core'`). Run them with `npx vitest run --project core`
  or `npm test -w @qa-evidence-toolkit/core`.
