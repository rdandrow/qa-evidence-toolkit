---
name: canvas-e2e
description: Write, change, or review Playwright end-to-end tests for the app in apps/desktop/e2e and e2e-desktop (Compare's canvas and the Report tab) - this repo's test state, the ComparePage and ReportPage page objects, samples, mutation table, pixel checks, and the traps met so far. Use before adding or editing any spec, a page object, e2e support or data files, store/testState.ts, or a test id or accessible name a spec relies on; when a canvas, annotation, intake or toolbar change needs e2e coverage; and with kit-testing:review-tests on any branch that touches them.
---

The general rules are the kit's: load `kit-testing:playwright-e2e` first (page objects,
locators, web-first assertions, no hard waits), and read its `non-dom-surfaces.md` for
the pattern this suite follows on the canvas (a test-only state reader, driving by
canvas coordinates, settling, one-pixel tolerances). This skill holds what's specific to
this repo. Commands and paths are in `.claude/project-profile.md` → **Test → E2E**. To
review e2e changes, run `kit-testing:review-tests`, which reads its `e2e-review.md` for
Playwright specs, and add the checks in **Reviewing** below.

Written at Phase 1 step 8 against Playwright 1.65. Where a line below says "documented",
it was read on playwright.dev for that version; check the docs again after a major bump.

## The setup in one screen

- `npm run e2e` builds the **e2e build** and serves it with `vite preview` on port 4317.
  Every spec runs against a production bundle, never the dev server, and never a server
  that was already running (`reuseExistingServer: false`).
- The e2e build is the normal bundle plus `window.__compareTest` (`main.tsx`, switched by
  `.env.e2e`). The normal build must not contain it: after touching that switch, run
  `npm run build` and check `grep -l __compareTest apps/desktop/dist/assets/*.js` finds
  nothing.
- Layout: `e2e/fixtures.ts` (the `test` and `expect` every spec imports),
  `e2e/pages/ComparePage.ts` and `ReportPage.ts` (all locators and actions), `e2e/data/samples.ts` (sample
  images, sizes read from the files), `e2e/support/` (pure helpers, the axe scan),
  `e2e/*.spec.ts` (one file per concern).
- The desktop app has a suite of its own, `apps/desktop/e2e-desktop` (`npm run e2e:desktop`), for what
  only Electron has: the menu, the dialogs, the window and its limits. It drives the page with the same
  `ComparePage`. Anything the page does by itself belongs here in `e2e/`, not there.
- `e2e/` is type-checked by `tsconfig.e2e.json` against the app's own types, and linted
  with the rest of the repo. Vitest skips it.

## The test state: `compare.state()`

`compare.state()` returns `TestState` (`src/store/testState.ts`): slots, layout, display
scale, annotations in native canvas pixels, selection, tool, text draft, undo and redo
counts.

- **No Konva in specs or the page object** (`window.Konva`, node attributes). The manual
  `canvas-check` skill reads Konva, for looking; specs don't.
- **A new field** goes into `TestState` and `readTestState` with a unit test in
  `testState.test.ts` first. **Renaming or removing one** changes `e2e/` in the same commit.
- **Import the app's types** (`import type { TestState } from '../../src/store/testState'`).
  At step 8 the first specs asserted `kind: 'rectangle'`; the type-check failed, because
  the model says `'rect'`.
- **Load images with `compare.loadPair`**, or call `compare.canvasSettled()` after getting
  them another way (a paste): until the app publishes the display scale, `state().scale`
  is stale. The first review of this suite found specs that read the scale straight after
  the canvas appeared.
- Poll after any action, then read once more for details:
  `await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)`.

## The Report tab

`ReportPage` (`e2e/pages/ReportPage.ts`, the `report` fixture in both suites) drives Report on
the page `compare` opened. Report reads its result from the DOM (the fields, and the preview as
text with `<mark>` placeholders), not from `TestState`.

- **A report of the comparison starts in Compare** (`report.startReportButton`): the annotated
  image is drawn from Compare's canvas, which isn't mounted while Report shows.
- **Placeholders come in the template's order, numbered per rule**: the title, the summary (the
  title again while it's empty), the steps, then Expected and Actual. `email-1` and
  `url-token-1` in one report, not `url-token-2`.
- **Exporting:** `report.exportZip()` clicks Export and returns the zip's files by their path in
  it (`report-…/report.md` first). `e2e/data/reportFiles.ts` builds what the export spec feeds
  a report: every secret in core's sample set (`@qa-evidence-toolkit/core/samples`) as text, a
  pasted log and a HAR, plus a PNG with a secret in a `tEXt` chunk and an SVG with one in its
  title, which only drawing the image again drops. Check exported files as `latin1` text, so a
  secret in a PNG's bytes is found too. `report.exportWithShortcut(field)` does the same with
  ⌘S / Ctrl+S pressed in a field. The desktop suite answers the Save dialog with
  `shell.answerSaveDialog(folder)` and reads the folder.
- **Something saved in the app** (the safe list, in `localStorage`) is checked in a new
  tab of the same context (`openInNewTab`), not after `page.reload()`: `sessionStorage` survives
  a reload too, and a mutation to it passed the reload version.
- **The environment differs by machine.** Playwright's Chromium device reports a Windows user
  agent even on a Mac, so assert the OS field isn't empty, not what it says. The desktop suite
  can check it exactly, against `sw_vers`.

## Driving the canvas

Helpers take **native canvas coordinates**; `ComparePage` converts (screen = the canvas
element's top-left + point × `state.scale`).

- `compare.drag(from, to)` draws, moves and resizes: `canvas.hover({ position })` first,
  then `page.mouse.down/move/up`. `compare.clickCanvas` and `doubleClickCanvas` are
  `canvas.click/dblclick({ position })`.
- Keep `steps` on the drag's move: Konva starts a drag only after the pointer has
  travelled a few pixels, and the drawing code ignores a drag under `MIN_DRAG`. (That
  Konva needs it is this repo's observation.)
- Positions from state: a resize handle at `x + width`, `y + height`; text double-clicked
  at `x + fontSize, y + fontSize / 2`; "on the Actual image" is `layout.images[1].x + ...`
  (`images` is null where a slot is empty; `cells` has its panel).
- Coordinates that came through the mouse: `screenPixels(state, n)` from
  `support/annotations.ts`. Narrow a kind with `shapes(state, 'rect')`, so the test body
  has no `if`.

## Keyboard, clipboard, files

- **Window shortcuts** (undo, redo, Delete, Escape, paste) go through
  `compare.press / undo / redo / paste`, on the page's keyboard: the app hears them on
  `window`, so there's no element to send them to. That's the one place `page.keyboard`
  is right.
- **Typing** goes to a locator: `compare.typeText` (`pressSequentially`, which appends)
  and `finishText` (`press('Enter')` on the editor).
- **Paste is real.** `compare.copyToClipboard(sample)` writes a PNG with
  `navigator.clipboard.write`, and `paste()` presses ⌘V / Ctrl+V. The config grants
  `clipboard-read` and `clipboard-write`. Since Playwright 1.62 the headless clipboard is
  isolated from the machine's (documented). This suite is Chromium only. Don't replace
  it with a synthetic `paste` event: that tests the handler, not the browser.
- **Drop** uses `locator.drop({ files })` (Playwright 1.60+).
- **File inputs:** `compare.chooseFile(label, path | { name, mimeType, buffer })`. A
  **filled slot has no file input** (it shows Clear instead): replace an image there by
  paste or drop.

## Samples

- `pair`, `mixed` (a phone beside a desktop capture), `tall` (two phone captures),
  `retina` or `trio` (three images, all of different sizes), from `data/samples.ts`. Sizes come from the PNG headers.
- **`pair` can't show layout:** it's two images of the same size, so every normalization
  mode lays them out the same way. A spec about layout, modes or annotations following
  an image uses `mixed`. At step 8 a "shape stays on its image when the mode changes"
  spec used `pair` and passed with the layout sync removed from `main.tsx`.
- `pair`, `mixed` and `retina` are all limited by the window's **width** at 1440x900;
  only `tall` is limited by its height. A "no taller than 75% of the window" assertion
  held with the limit removed until a `tall` case was added.
- `compare.drawnPng(width, height)` draws a heavy PNG at run time, for size limits: a file that
  big doesn't belong in the repo.
- New samples are drawn by `apps/desktop/fixtures/generate.mjs` (no dependencies,
  deterministic). Add to it and rerun it; never add a real screenshot. The repo is public.

## Prove the spec can fail

For each new spec, break the behavior it names and watch it fail. Use
`kit-testing:review-tests`' `mutate.sh`, or copy the file first and restore it from the
copy: **never `git checkout -- <file>`**. At step 7(a) a mutation restored that way took
an uncommitted edit to the same file with it. The suite rebuilds on every run, so a
mutation takes a few seconds. Mutations that worked:

| Behavior | Break | Spec that must fail |
|---|---|---|
| history is started | delete `trackAnnotationHistory()` in `main.tsx` | undo and redo |
| layout sync is started | delete `syncAnnotationsWithLayout()` in `main.tsx` | shape stays on its image |
| a drag moves a shape | delete `onDragEnd` in `AnnotationLayer.tsx` | moves a shape |
| double-click edits text | delete `onDblClick` in `ComparisonCanvas.tsx` | types text and edits it |
| a click in a shape starts text | `over === null` for `over !== null` in `typesInside` | types text inside a shape |
| a drag with the text tool only moves | delete `onDragStart` in `ComparisonCanvas` | drags a shape with the text tool |
| a handle over text is only a handle | `onHandle: false` in `ComparisonCanvas` | leaves text alone when a resize handle |
| boxed text is still editable | return `[]` from `idsUnderPointer` in `ComparisonCanvas` | edits text that a box was drawn around |
| whole-pixel Stage | change the `Math.floor` in `ComparisonCanvas.tsx` | side by side, scaled to fit |
| the a11y scan sees the page | make the error text `text-red-200` | page with an error |
| export at native size | `width: size.width - 1` in `renderAtNativeSize` | exports a PNG at the canvas's native size |
| an open text edit is in the export | drop `KonvaRenderer.flushSyncFromReconciler` around the commit | the export matches the screen |
| handles left out | drop `stage.find('Transformer')` from the hidden nodes | the export matches the screen |
| a drawing in progress left out | drop `name={NOT_EXPORTED_NAME}` on the draft | leaves a shape still being drawn out |
| white background | `CANVAS_BACKGROUND = '#d4d4d4'` in `lib/canvasExport.ts` | the export matches the screen |
| bold face bundled | drop `import '@fontsource/inter/700.css'` | loads the bundled canvas font |
| copy writes a PNG | `'text/plain'` for `'image/png'` in the `ClipboardItem` | copies the image |
| the canvas shows from the first image | `.every(Boolean)` for `.some(Boolean)` in `ComparisonView` | shows the canvas from the first image |
| a panel takes a dropped file | drop the `dropOnSlot` call in `ComparisonCanvas` | takes a file dropped on an empty panel |
| markup stays on a filled panel | drop `before.image === null \|\|` in `keepsItsMarkup` | keeps what is drawn on an empty panel |
| empty panels left out | return before `drawStrips` in `renderComparison` | leaves the empty panel out |
| the fourth image is drawn | `D: null` in `ComparisonCanvas`' `decoded` | exports all four images |
| the stub's image is the canvas | `width: 1, height: 1` for `...rendered.size` | the finding stub validates |
| a stray drop is caught | delete `useStrayIntake()` in `App.tsx` | keeps the work when a file is dropped beside the slots |
| shortcuts pause behind the panel | delete `paused: helpOpen` in `ComparisonView` | takes the focus, keeps the canvas shortcuts out |
| an oversized export is refused | delete the `fitsOneCanvas` check in `renderComparison` | says why when the image would be too large |
| an export looks the same in both themes | a `matchMedia` color on the canvas background | exports the same image in the dark theme |
| text cut at a panel is reported | `skipStroke: true` → a width of 0 in `markupLeftOut` | says when text that runs onto an empty panel |
| a report keeps its writing when the comparison comes again | `if (true)` for `if (!state.draft)` in the `report` store's `start` | brings the comparison into the report again |
| Copy Markdown copies the redacted report | write `draft.title` in `copyReportMarkdown` | shows the report redacted as it is written |
| the preview's placeholders are legible | `text-ink-muted` for `text-on-accent` on the `<mark>` | the Report tab (a11y, both themes) |
| the desktop app's real macOS version | `'10.15.7'` for `process.getSystemVersion()` in `preload.ts` | fills the report with the Mac's own version (`e2e:desktop`) |
| the stacked preview at its full height | `min-h-0` on the preview's `<section>` at every width (and the `<pre>`'s `flex-1 overflow-auto`) | puts the preview under the fields, at its full height |
| every image drawn again as PNG | `reportPreview(draft, choices)` for `reportPreview(await withPngImages(…), choices)` in `exportReport` | goes from an annotated comparison to an exported report with no known secret (`reportExport.spec.ts`) |
| a HAR is trimmed | `trimmed = text` for `trimHar(text)` in `readReportFile` | the same, and adds a HAR and a log dropped on the report |
| the safe list is saved in the app | `sessionStorage` for `localStorage` in `store/keepList.ts` | keeps a value chosen in the review, and the saved list when the app is opened again |
| Export uses the person's choices | empty `choices` in `exportReport` | the same |
| the desktop app writes the report's folder | `return { status: 'cancelled' }` for `files.saveReport(…)` in `main.ts` | exports a report to a folder where the Save dialog says (`e2e:desktop`) |
| the page never scrolls, only its panels | drop `relative` from the form column in `ReportView` | scrolls the fields and the preview inside their panels, never the page |
| the preview shows a log beside report.md | `[]` for the `file.kind === 'text'` entries in `ReportPreview`'s `files` | shows a pasted log in the preview as it will be exported |
| a cancelled export says nothing | `(name ? … : 'Export cancelled')` for the `done` of `exportImage` in `ComparisonView` | says nothing when the Save dialog is cancelled (`e2e:desktop`) |
| Report listens to the menu (its Undo reaches a field) | `void useMenuCommands.length; void ({` for `useMenuCommands({` in `ReportView` | the same desktop test |

| ⌘S exports the report in a browser | `void useReportKeyboard` for the `useReportKeyboard({…})` call in `ReportView` | exports with the shortcut while typing in a field |
| Copy image says Copied | `copying.then(() => {}, () => {})` in `ComparisonView`'s `copyImage` | copies the image, and the copy pastes back in |
| an email's choice opens in the row's own line | `w-full` on the choice's `span` in `RedactionReview` | keeps a value chosen in the review |
| the a11y scan sees the file tabs and the open choice | `aria-selected:text-line` on the tab in `ReportPreview`; a nameless `<button>` in the choice | the Report tab with a log's tab shown and an email's safe-list choice open |
| the menu's Export is named for the tab | drop `item.label = label` in `main.ts`; or `view: 'compare'` in `useMenuCommands`' `setMenuState` | names the menu's Export for the tab showing (`e2e:desktop`) |
| the menu's Export reaches Report | `onExport: nothing` in `ReportView` | the same desktop test |

Add a row for each new mutation that worked. Then `npm run e2e -- --repeat-each 10`. In
CI a test that passes only on a retry fails the run (`failOnFlakyTests`).

## Accessibility scan

`scanA11y()` (fixture) runs axe with the WCAG 2.0/2.1 A and AA tags and returns trimmed
problems; assert `toEqual([])`. The `<canvas>` is excluded on purpose (its content is
pixels); `a11y.spec.ts` scans each state in light and in dark. The plan records "the canvas has no keyboard path" as a known limit. Put the
page in the state you mean before scanning.

## Pixel checks

- **The canvas repaints on the next animation frame** (Konva batches draws), so call
  `compare.canvasPainted()` (two animation frames, not a timeout) before any screenshot
  of it. `compare.labelPixels(slot)` does this already.
- Label specs (step 7(a)) compare two `labelPixels` from the same run with
  `Buffer.equals`: poll for "changed"; read once for "unchanged", after the state it
  depends on has been polled.
- **Export against the screen** (`export.spec.ts`, step 7(b)): the downloaded PNG
  (`compare.exportPng` / `exportWithShortcut`) against `compare.canvasScreenshot()`, at
  **scale 1** only: the spec sets a 1920x1200 viewport and asserts `state.scale` is 1
  first. At smaller windows, check the PNG's size against `layout.canvas` (`pngSize`).
  Decode in the browser (`compare.pixels`) and compare with `pixelDifference`
  (`support/pixels.ts`); the measured difference was zero, so the spec allows none.
  Deselect first (Escape, then poll `selectedId`): the export leaves out the handles.
- **A font check must read the faces.** `document.fonts.check('700 16px Inter')`
  succeeds with only the 400 face bundled; `compare.fontFaces` lists the faces and
  their status. A mutation check found this.
- An export during a drag: `compare.startDrag(from, to)`, export with the shortcut, then
  `releaseMouse()`.

## Locators

- Role and accessible name by default. A test id where the name is **user data,
  generated, or absent**: the slots (their labels are editable, and multi-image adds and
  removes them) and the canvas container. Keep **one** spec that finds a slot by role and
  name (`slotByName`).
- Every locator lives in a page object (`ComparePage`, `ReportPage`).

## Reviewing

Run `kit-testing:review-tests` (its `e2e-review.md` has the general checklist, runs and
flow map, with `<e2e>` = `apps/desktop/e2e`), and add these:

```sh
cd apps/desktop
grep -rnE "window\.Konva|Konva\.stages" e2e        # read the test state instead
grep -rnE "from '@playwright/test'" e2e/*.spec.ts  # specs import ./fixtures
```

- A coordinate through the mouse compared with `toBe`, not `screenPixels`.
- Screen coordinates typed into a spec, or a handle, text or image position hard-coded
  instead of computed from the state.
- A drag with its `steps` removed, or one that never releases.
- A screenshot of the canvas taken before `compare.canvasPainted()`.
- `pair` in a spec about layout, modes, or annotations following an image.
- Literals copied from the app instead of derived from `data/samples.ts`, the state, or
  the app's types.
- A `TestState` field renamed or removed without the specs changing in the same commit,
  or added with no unit test in `testState.test.ts`.
- The `__compareTest` switch still compared with `=== 'true'`, and still absent from the
  normal build (the grep in **The setup**).

If a review turns up a rule that isn't here, add it in the same PR, with what happened.

## Traps met so far

- **"Nothing is shown" must wait for the thing that would show it.** `toHaveText('')` passes
  at once, so straight after a click it checks an export still on its way: with a message
  shown on a cancelled export, the spec passed one run in ten. Wait for a sign the work is
  over that isn't on the page (`shell.saveDialogsAnswered()`, counted in the main process),
  then `compare.canvasPainted()`, then assert. Under the mutation it now fails every time.
- **A test that's flaky in CI and passes locally may still be the app.** The same spec failed
  twice in CI with an empty status; timing marks in the export path showed `canvas.toBlob`
  taking 6.7 s (`canvas-conventions`, **Export**). `--repeat-each` only showed it once the
  spec waited properly, at about one run in twenty.

- **axe doesn't fail text the same colour as its background.** A contrast of exactly 1:1 comes
  back as "needs review" (incomplete), which `scanA11y` doesn't report, so a mutation to the
  background's own colour survives. Mutate to a colour that's merely too close (`text-line` on
  the accent) to prove a scan sees an element.
- `getByRole('button', { name: 'Choose file' })` matches the hidden file input too
  (`Choose file for Expected`): use `exact: true` or the label locator.
- A slot's error is the `alert` **inside** that slot (`compare.slotError`), never a
  page-wide `getByRole('alert')`.
- `data-active="true"` marks a slot the user pressed, and nothing else.
- Parameter properties (`constructor(private page: Page)`) don't compile here
  (`erasableSyntaxOnly`), and since Playwright 1.65 field initialisers that use one
  break at runtime: assign fields in the constructor body.
- **Keys that move the caret differ by platform.** `End` and `Home` don't move the caret
  in a text field on macOS, and focusing a field leaves the caret at the start, so
  `press('End')` then `press('Backspace')` deletes nothing locally and a character on
  Linux CI. Use `selectText()` then `ArrowRight` (`compare.pressAtEndOfLabel`), or `fill`.
- A "nothing happens" assertion for a paste: a slot that took it is in
  `state.loadingSlots` in the same tick, before its image arrives. Assert that's empty,
  then the names.
