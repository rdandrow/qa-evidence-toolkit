---
name: desktop-bridge
description: Add or change a call between the page and the Electron shell in apps/desktop (window.desktopApp) - the type, the channel, the preload, the main process's handler and its argument checks, the browser fallback, the test fake, and the desktop e2e that covers the wiring. Use before adding anything the page asks the desktop app for (a dialog, a file write, a system value, a menu state), or changing what an existing call takes or returns.
---

The rules are in `CLAUDE.md` → **Desktop shell**: nothing under `src` imports Electron, the
page knows the shell only as `window.desktopApp`, every call is narrow, and its arguments are
checked in the main process. This is the procedure, in the order that keeps the build green.
It was followed for `saveImage`, `openImages`, `systemVersion` and `saveReport`.

## 1. Decide the call's shape first

- **One call per need, named for it** (`saveReport(folder, files)`), never a general one
  (`writeFile(path, bytes)`). The page never names a path: it suggests a name, and the person
  picks the place in a dialog.
- **Plain data across the bridge**: strings, numbers, `Uint8Array`, arrays and objects of
  them. Results are a small union the page can switch on (`SaveResult`: `saved`, `cancelled`,
  `failed` with a reason the header can show).
- **State the menu shows is one call, sent whole** (`setMenuState({ view, canExport })`), and
  the shell decides what it means (`menuItemStates` in `electron/menu.ts`: labels, what's on).
  The page never sends a label or an item's id. A `send` has no one to throw to (an error in
  `ipcMain.on` is an uncaught exception in the main process), so its handler reads a bad
  argument as the harmless state, where an `invoke` handler throws.
- **The browser has no bridge.** Decide now what the page does without it (Report's export
  downloads a `.zip`; Compare's downloads the PNG). Everything must still work in a browser.

## 2. Test-first in the main process's module

The rule lives in a module beside `main.ts` that doesn't import Electron at run time
(`electron/files.ts`, `menu.ts`, `security.ts`), with its tests (`// @vitest-environment node`).

- **Refuse bad arguments without asking anything**: a name that's a path (`../x`, `a/b`,
  `a\b`), hidden (`.x`), empty, not a string; bytes that aren't a `Uint8Array`; too many items;
  two names a Mac's disk reads as one (case). Throw (the page sent something it never would),
  and assert the dialog wasn't called. `it.each` over the bad cases.
- **One dialog at a time** (`ask`): a second call while one is open fails with a reason,
  never a silent cancel.
- **A limit the main process enforces is the page's too.** Put it in `desktopApp.ts` as a
  constant both import (`MOST_REPORT_FILES`), and have the page stop short of it with a plain
  message where the person meets it (`MAX_ATTACHMENTS`, when adding). Otherwise the guard's
  "Not a report to save" reaches the header as `Error invoking remote method …` (found by
  `/code-review`; the owner chose to fix it).
- **Never overwrite by surprise**: `mkdir` without `recursive`, so a folder that's there fails
  (`EEXIST`) with a message saying so.
- **Writes are tracked** (`track`), as one job when they belong together, so closing the
  window waits for them (`isSaving`, `finishSaving`). Test it with a payload large enough to
  still be writing when checked, then `finishSaving` and count the files.
- Remember the last folder used, as macOS no longer does for Electron's dialogs.

## 3. Wire it, in this order

1. `src/lib/desktopApp.ts`: the method on `DesktopApp`, with a doc comment, and any types it
   takes (`ReportFile`). The page's code imports types from here, never from `electron/`.
2. `electron/channels.ts`: a channel name.
3. `electron/preload.ts`: `ipcRenderer.invoke` (a result) or `send` (fire and forget).
4. `electron/main.ts`: `ipcMain.handle` / `on`, calling `requireAppPage(event)` first, then the
   module. The dialog itself (`dialog.showSaveDialog` and friends) is supplied through the
   module's `Dialogs`, attached to `mainWindow` when there is one.
5. `src/test/fakeDesktopApp.ts`: a `vi.fn` for it, defaulting to the harmless answer
   (`cancelled`), or `tsc` fails on every test that uses the fake.
6. The page's action (in a store's actions file) reads `desktopApp()`, and falls back to the
   browser path without it. Unit-test both with `fakeDesktopApp()` and without.

## 4. Cover the wiring end to end

The unit tests can't see the channel, the preload or the handler. Add a spec in
`e2e-desktop/` that goes through the real thing: answer the native dialog with
`shell.answerSaveDialog(path)` / `answerOpenDialog(paths)` (the real ones can't be driven),
act on the page, and read what landed on disk. Then mutate the handler in `main.ts` (return
`cancelled` instead of calling the module) and watch the spec fail; rebuild the Electron side
(`npm run build:electron`) after restoring it. Add the row to `canvas-e2e`'s mutation table.

For menu state, read it back from the real menu (`shell.menuItemLabel(id)`,
`menuItemEnabled(id)`), on each tab and after switching back: `MenuItem.label` and `enabled`
can be set on a live menu (Electron 45's `electron.d.ts`: "This property can be dynamically
changed"), so no rebuild of the menu is needed.

## 5. Check by hand

Run `npm run app` and use the real dialog once: its title, button label and starting folder
are what the person sees, and no test reaches them. A path the page alone can show can be
checked in a browser with a faked bridge (the profile's **Audit → Probes**).
