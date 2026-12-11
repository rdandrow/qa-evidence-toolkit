# Compare — `@qa-evidence-toolkit/desktop`

The Compare module of the QA Evidence Toolkit. A macOS desktop GUI app for QA teams: paste or drop two to four screenshots, normalize them to the
same size, annotate the differences, and export a single side-by-side PNG for a bug ticket.

## Stack

- Vite + React + TypeScript
- Tailwind CSS
- Electron for the desktop app
- Konva / react-konva for the canvas and annotations
- Zustand for state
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
