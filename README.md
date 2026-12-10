# QA Evidence Toolkit

[![CI](https://github.com/rdandrow/qa-evidence-toolkit/actions/workflows/ci.yml/badge.svg)](https://github.com/rdandrow/qa-evidence-toolkit/actions/workflows/ci.yml)

A suite of QA tools built around one workflow: **capture, document, diagnose**.

| Module | Status | Where |
|---|---|---|
| **Compare** (Splitshot): paste two to four screenshots, normalize, annotate, export a side-by-side PNG | In progress | `apps/desktop` |
| **Report**: turn evidence into a redacted, Jira-ready bug report | Planned | `apps/desktop` |
| **Triage**: find flaky tests and cluster CI failures | Planned | `packages/triage` |
| **Core**: the shared evidence model (`Finding`) the modules exchange | In progress | `packages/core` |

## Development

Requires Node.js (version in `.nvmrc`) and npm (npm workspaces).

```bash
npm install
npm run dev        # desktop app in the browser
npm test           # all workspaces
npm run lint
npm run typecheck
npm run build
```

## License

[MIT](LICENSE)
