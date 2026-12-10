# Splitshot (Compare) — `@qa-evidence-toolkit/desktop`

The Compare module of the QA Evidence Toolkit. A macOS desktop GUI app for QA teams: paste or drop two to four screenshots, normalize them to the
same size, annotate the differences, and export a single side-by-side PNG for a bug ticket.

## Stack

- Vite + React + TypeScript
- Tailwind CSS
- Konva / react-konva for the canvas and annotations
- Zustand for state
- Vitest + Testing Library for tests, oxlint for linting

## Development

Run from the repo root (npm workspaces hoist dependencies there):

```bash
npm install
npm run dev
```

The web app runs standalone in the browser during development. The Electron shell will be added
to this workspace later.
