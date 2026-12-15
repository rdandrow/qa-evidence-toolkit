# Compare and Report — `@qa-evidence-toolkit/desktop`

The QA Evidence Toolkit's desktop app, a macOS GUI for QA teams, with two modules as tabs:

- **Compare**: paste or drop two to four screenshots, normalize them to the same size, annotate
  the differences, and export a single side-by-side PNG for a bug ticket.
- **Report**: turn the comparison into a bug report: fields, logs and trimmed HAR files, a live
  redacted Markdown preview, a review to keep or redact each value found, and export of
  `report.md` with its files (a folder in the desktop app, a `.zip` in a browser).

## Stack

- Vite + React + TypeScript
- Tailwind CSS
- Electron for the desktop app
- Konva / react-konva for the canvas and annotations
- Zustand for state
- fflate for the report's `.zip` in a browser
- Vitest + Testing Library for tests, oxlint for linting

## Development

Run from the repo root (npm workspaces hoist dependencies there):

```bash
npm install
npm run dev
```

The web app runs standalone in the browser during development. `npm run app` builds it and opens
it as a macOS app, through the Electron shell in `electron/`:

- `main.ts` wires up the window, the menu bar, the Save and Open dialogs and the page's address
- `preload.ts` gives the page `window.desktopApp`, the only thing it knows of Electron
- `appFiles.ts`, `security.ts`, `menu.ts` and `files.ts` hold the rules, with their tests

`npm run electron:install` fetches Electron ahead of time (it's otherwise fetched on first use),
and `npm run e2e:desktop` tests the real app.
