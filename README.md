# QA Evidence Toolkit

[![CI](https://github.com/rdandrow/qa-evidence-toolkit/actions/workflows/ci.yml/badge.svg)](https://github.com/rdandrow/qa-evidence-toolkit/actions/workflows/ci.yml)

A suite of QA tools built around one workflow: **capture, document, diagnose**.

| Module | Status | Where |
|---|---|---|
| **Compare** (Splitshot): paste two to four screenshots, normalize, annotate, export a side-by-side PNG | In progress | `apps/desktop` |
| **Report**: turn evidence into a redacted, Jira-ready bug report | Built: a Report tab with a live, redacted Markdown preview, a review to keep or redact each value found (and a safe list for test accounts), logs and trimmed HAR files, and export of `report.md` with its files (a folder in the desktop app, a `.zip` in a browser) | `apps/desktop` |
| **Triage**: find flaky tests and cluster CI failures | In progress: the JUnit XML and Playwright JSON parsers are built, and nothing uses them yet | `packages/triage` |
| **Core**: the shared evidence model (`Finding`) the modules exchange, redaction, HAR trimming, and the Markdown and JSON exporters | In progress | `packages/core` |

## Known limits (Compare)

- The canvas can't be drawn on from the keyboard. Everything around it can be used that way.
- Nothing looks inside a screenshot: check for secrets before you share an export.

## Known limits (Report)

- Redaction reduces risk; it can't promise nothing sensitive remains. It finds the formats
  listed in [`packages/core`](packages/core/README.md) and reads text only: a screenshot is
  drawn again as a PNG (its metadata goes), but text in the picture stays. Read a report
  before you share it.
- A log or HAR file can be at most 2 MB (a HAR once trimmed).
- An exported image can be at most 65,535 pixels on a side and about 268 million in all, the
  most a browser canvas holds. Very tall full-page captures can pass that in Fit or Stretch.

## Development

Requires Node.js (version in `.nvmrc`) and npm (npm workspaces).

```bash
npm install
npm run app        # Compare and Report as a macOS desktop app
npm run dev        # the same app in a browser, for development
npm test           # all workspaces
npm run lint
npm run typecheck
npm run build
```

The desktop app runs from source for now: it isn't packaged or signed, so the Dock shows
Electron's icon and name.

## License

[MIT](LICENSE)
