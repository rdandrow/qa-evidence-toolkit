# `@qa-evidence-toolkit/triage`

Reads CI test reports, to find flaky tests and group failures by cause. So far it holds the
parsers; storage, flake detection, clustering, the CLI and the dashboard come next (suite handoff,
steps 12 and 13).

```ts
import { parseReport } from '@qa-evidence-toolkit/triage'

const result = parseReport(text) // JUnit XML or Playwright JSON, told apart by content
if (result.ok) result.report.tests // each with its outcome and every attempt
else result.error // why the file was refused
```

`src/report.ts` documents the shape both formats become.

## What to know

- **"Flaky" is how a test behaved, not why.** It failed and then passed on a retry. The app can be
  at fault as easily as the test.
- **Text comes back unredacted.** Errors and stacks can hold secrets. Redact before showing or
  exporting them.
- **A refusal can quote the report.** `result.error` may repeat text from the file, so escape it
  before printing it to a terminal or a page.
- **JUnit XML often hides retries.** Playwright by default, and Vitest, write a test that passed on
  its second try as a plain pass. For Playwright, use the JSON report, or set `includeRetries: true`
  on the `junit` reporter.
- **Without `includeRetries`, Playwright's JUnit failure text holds every attempt's output**, so
  the same failure reads differently depending on how often it was retried.
- **Neither parser reports a commit or run id.** Whoever stores the results supplies them.
- **A JUnit hostname is a project only in Playwright's reports.** Elsewhere it's a machine, and is
  left out: a report merged from several machines can hold the same test more than once.
- **A test can appear twice** with the same suite, name and project (generated or repeated tests).
  The parsers keep both.

## Rules

- No DOM or Node globals in the parsers (`"types": []` enforces it), so other projects can reuse
  them. Relative imports end in `.ts`, so plain Node can load the package; `npm run check:node-import`
  proves it.
- Reports are untrusted files. A parser checks what it reads and refuses the rest with a reason.

## Fixtures

`fixtures/` holds reports from real runs of the made-up tests in `fixtures/source` (Playwright
1.65.2, Vitest 5.1.2), with the machine's paths and hostname replaced. To make them again, copy
`fixtures/source` somewhere outside the repo with `node_modules` linked in, then:

- `npx playwright test` writes `playwright.json` and `playwright-junit.xml`; with `WITH_RETRIES=1`
  it writes `playwright-junit-retries.xml` in place of the second
- `npx vitest run --root . totals.test.ts unhandled.test.ts --reporter=junit --outputFile=vitest-junit.xml`

Replace every absolute path and hostname before committing: this repo is public.
