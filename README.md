# QA Evidence Toolkit

[![CI](https://github.com/rdandrow/qa-evidence-toolkit/actions/workflows/ci.yml/badge.svg)](https://github.com/rdandrow/qa-evidence-toolkit/actions/workflows/ci.yml)

A suite of QA tools built around one workflow: **capture, document, diagnose**.

| Module | Status | Where |
|---|---|---|
| **Compare** (Splitshot): paste two to four screenshots, normalize, annotate, export a side-by-side PNG | In progress | `apps/desktop` |
| **Report**: turn evidence into a redacted, Jira-ready bug report | In progress: the Report tab writes a report with a live, redacted Markdown preview and copies it; the redaction review, attachments and export to files are next | `apps/desktop` |
| **Triage**: find flaky tests and cluster CI failures | Planned | `packages/triage` |
| **Core**: the shared evidence model (`Finding`) the modules exchange, redaction, and the Markdown and JSON exporters | In progress | `packages/core` |

## Known limits (Compare)

- The canvas can't be drawn on from the keyboard. Everything around it can be used that way.
- Nothing looks inside a screenshot: check for secrets before you share an export.
- An exported image can be at most 65,535 pixels on a side and about 268 million in all, the
  most a browser canvas holds. Very tall full-page captures can pass that in Fit or Stretch.

## Development

Requires Node.js (version in `.nvmrc`) and npm (npm workspaces).

```bash
npm install
npm run app        # Compare as a macOS desktop app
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
