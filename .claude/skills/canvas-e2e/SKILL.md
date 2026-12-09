---
name: canvas-e2e
description: Write or change Playwright end-to-end tests for the Compare app in apps/desktop/e2e - driving the Konva canvas by coordinates, reading the app through the test-only state, real clipboard and drop, sample images, the accessibility scan, and (from step 7) pixel checks. Use before adding or editing any spec, the ComparePage page object, e2e support or data files, store/testState.ts, or a test id or accessible name a spec relies on, and when a canvas, annotation, intake or toolbar change needs e2e coverage.
---

Load `kit-testing:playwright-e2e` first: it has the general rules (page objects, locator
priority, web-first assertions, no hard waits). This skill adds what a canvas app needs
and this repo's facts. Commands and paths are in `.claude/project-profile.md` → **Test →
E2E**. After writing specs, run the local `e2e-review` skill.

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
  `e2e/pages/ComparePage.ts` (all locators and actions), `e2e/data/samples.ts` (sample
  images, sizes read from the files), `e2e/support/` (pure helpers, the axe scan),
  `e2e/*.spec.ts` (one file per concern).
- `e2e/` is type-checked by `tsconfig.e2e.json` against the app's own types, and linted
  with the rest of the repo. Vitest skips it.

## Reading the app: the test state, never Konva

Konva shapes aren't in the accessibility tree, so there's nothing to locate. A spec reads
`compare.state()`, which returns `TestState` (`src/store/testState.ts`): slots, layout,
display scale, annotations in native canvas pixels, selection, tool, text draft, undo
and redo counts.

- **Don't read Konva** (`window.Konva`, node attributes) in a spec or the page object. The
  manual `canvas-check` skill does, for looking; specs don't, because a Konva upgrade or
  a bundling change breaks them for no product reason.
- **Need to see something new?** Add a field to `TestState` and `readTestState`, with a
  unit test in `testState.test.ts` first. Adding is free. **Renaming or removing a field
  breaks specs**: change `e2e/` in the same commit.
- **Import the app's types** (`import type { TestState } from '../../src/store/testState'`).
  At step 8 the first specs asserted `kind: 'rectangle'`; the type-check failed, because
  the model says `'rect'`. A hand-written copy of the type would have let that through.
- **Load images with `compare.loadPair`**, or call `compare.canvasSettled()` after
  getting them in another way (a paste). The app publishes the display scale just after
  the canvas first renders; until then `state().scale` is stale, and every coordinate
  computed from it is off. `canvasSettled` waits until the canvas is on screen at the
  size the state says it has. The first `e2e-review` of this suite found specs that read
  the scale straight after the canvas appeared.
- State is plain data, read at one instant. **Poll it** after any action:
  `await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)`,
  then read once more for the details. A bare `expect(await compare.state())` right
  after an action is a non-retrying assertion: documented as a cause of flaky tests.

## Driving the canvas

Give helpers **native canvas coordinates** (the ones annotations are stored in). The page
object converts: screen = canvas element's top-left + point × `state.scale`.

- `compare.drag(from, to)` draws, moves and resizes. It reaches `from` with
  `canvas.hover({ position })`, a locator action, so Playwright waits until the canvas
  is visible, has stopped moving and would receive the press. Then it uses
  `page.mouse.down/move/up`. Raw mouse calls **wait for nothing** (they aren't in
  Playwright's actionability table; they only dispatch events), so never start a
  gesture with `page.mouse.move` to a computed point: on a page still laying out, the
  press lands on whatever is there.
- `compare.clickCanvas` and `doubleClickCanvas` are `canvas.click/dblclick({ position })`.
- Keep `steps` on the drag's move. Konva starts a drag only after the pointer has
  travelled a few pixels, and the drawing code ignores a drag under `MIN_DRAG`: one
  jump from press to release can be read as a click. (Playwright documents `steps`;
  that Konva needs it is this repo's observation.)
- **Compute positions from state, not constants**, when they depend on the layout:
  a resize handle is at the selected shape's corner (`x + width`, `y + height`), text
  is double-clicked at `x + fontSize, y + fontSize / 2`, "on the Actual image" is
  `layout.b.x + ...`.
- **Allow for whole screen pixels.** A requested canvas point lands within one screen
  pixel, which is `1 / scale` canvas pixels: assert with
  `screenPixels(state, n)` from `support/annotations.ts`, never `toBe` on a coordinate
  that came through the mouse. Counts, ids, kinds and text are exact.
- Narrow a kind with `shapes(state, 'rect')`, so the test body has no `if`.

## Keyboard, clipboard, files

- **Window shortcuts** (undo, redo, Delete, Escape, paste) go through
  `compare.press / undo / redo / paste`, which use the page's keyboard: the app hears
  them on `window`, so there's no element to send them to. That's the one place
  `page.keyboard` is right; Playwright's docs otherwise prefer `locator.press`.
- **Typing** goes to a locator: `compare.typeText` (`pressSequentially`, which appends)
  and `finishText` (`press('Enter')` on the editor).
- **Paste is real.** `compare.copyToClipboard(sample)` writes a PNG with
  `navigator.clipboard.write`, and `paste()` presses ⌘V / Ctrl+V. The config grants
  `clipboard-read` and `clipboard-write`. Since Playwright 1.62 the headless clipboard
  is isolated from the machine's (documented). Which browsers support these
  permissions isn't documented; this suite is Chromium only. Don't replace this with a
  synthetic `paste` event: that tests the handler, not the browser.
- **Drop** uses `locator.drop({ files })` (Playwright 1.60+), an external drag-and-drop.
- **File inputs:** `compare.chooseFile(label, path | { name, mimeType, buffer })`. A
  **filled slot has no file input** (it shows Clear instead), so replace an image there
  by paste or drop.

## Samples

- Use `pair`, `mixed` (a phone beside a desktop capture), `tall` (two phone captures) or `retina` from
  `data/samples.ts`. Sizes come from the PNG headers, so expectations are derived, not
  typed in.
- **Pick the sample that can show the change.** `pair` is two images of the same size:
  every normalization mode lays them out the same way. A spec about layout, modes or
  annotations following an image must use `mixed`. At step 8 the first "shape stays on
  its image when the mode changes" spec used `pair` and still passed with the layout
  sync removed from `main.tsx`.
- New samples are drawn by `apps/desktop/fixtures/generate.mjs` (no dependencies,
  deterministic). Add to it and rerun it; never add a real screenshot. The repo is public.

## Prove the spec can fail

A green e2e run proves the page didn't crash. For each new spec, break the behavior it
names and watch it fail, then restore. **Commit everything first** (`git status` must be
clean), then mutate, run, and `git checkout -- <file>`; or use
`kit-testing:review-tests`'s `mutate.sh`, which backs the file up. At step 7(a) a
mutation was restored with `git checkout` while the same file held an uncommitted edit,
and the edit went with it. The suite rebuilds on every run, so a
mutation takes a few seconds. Mutations that worked at step 8:

| Behavior | Break | Spec that must fail |
|---|---|---|
| history is started | delete `trackAnnotationHistory()` in `main.tsx` | undo and redo |
| layout sync is started | delete `syncAnnotationsWithLayout()` in `main.tsx` | shape stays on its image |
| a drag moves a shape | delete `onDragEnd` in `AnnotationLayer.tsx` | moves a shape |
| double-click edits text | delete `onDblClick` in `AnnotationLayer.tsx` | types text and edits it |
| whole-pixel Stage | change the `Math.floor` in `ComparisonCanvas.tsx` | side by side, scaled to fit |
| the a11y scan sees the page | make the error text `text-red-200` | page with an error |
| export at native size | `width: size.width - 1` in `renderAtNativeSize` | exports a PNG at the canvas's native size |
| an open text edit is in the export | drop `KonvaRenderer.flushSyncFromReconciler` around the commit | the export matches the screen |
| handles left out | drop `stage.find('Transformer')` from the hidden nodes | the export matches the screen |
| a drawing in progress left out | drop `name={NOT_EXPORTED_NAME}` on the draft | leaves a shape still being drawn out |
| white background | `BACKGROUND_COLOR = '#d4d4d4'` | the export matches the screen |
| bold face bundled | drop `import '@fontsource/inter/700.css'` | loads the bundled canvas font |
| copy writes a PNG | `'text/plain'` for `'image/png'` in the `ClipboardItem` | copies the image |
| the stub's image is the canvas | `...layout.a` for `...layout.canvas` | the finding stub validates |

Then `npm run e2e -- --repeat-each 10`. In CI a test that passes only on a retry fails
the run (`failOnFlakyTests`).

## Accessibility scan

`scanA11y()` (fixture) runs axe with the WCAG 2.0/2.1 A and AA tags and returns trimmed
problems; assert `toEqual([])`.
- Put the page in the state you mean **before** scanning (a web-first assertion on
  something that state shows). Documented: scan results describe the page at that instant.
- The `<canvas>` is excluded: its content is pixels. Automated scans find common
  problems only; the plan records "the canvas has no keyboard path" as a known limit.
- Don't add `exclude()` or `disableRules()` to get green. Fix the markup, or ask.

## Pixel checks

The label specs (step 7(a)) are the first to read pixels: `compare.labelPixels(slot)`
screenshots the area above an image, and a spec compares two of those with
`Buffer.equals` ("the label changed", "the other one didn't"). Both come from the same
run, so no baseline is stored and the platform doesn't matter.
- **The canvas repaints on the next animation frame** after a change (Konva batches
  draws). Pixels read straight after an action can be the old picture, which makes a
  "changed" check flaky and an "unchanged" check blind. `labelPixels` calls
  `compare.canvasPainted()` first (two animation frames, not a timeout); do the same
  before any other screenshot of the canvas.
- Poll for a change (`expect.poll(async () => (await labelPixels()).equals(before)).toBe(false)`);
  read once for "unchanged", after the state it depends on has been polled.

Export against the screen (`export.spec.ts`, step 7(b)):
- No stored baselines: Playwright names them per platform and CI is Linux. The spec
  compares two images from **the same run**, the downloaded PNG (`compare.exportPng` /
  `exportWithShortcut`, through the `download` event) and `compare.canvasScreenshot()`.
- They're only comparable at **scale 1**: the spec sets a viewport wide enough for the
  sample pair (`test.use({ viewport: { width: 1920, height: 1200 } })`) and asserts
  `state.scale` is 1 first. At smaller windows, check the PNG's size against
  `layout.canvas` (`pngSize`) instead.
- Decode in the browser (`compare.pixels`, `createImageBitmap` and `getImageData`), so
  no image library is needed, and compare with `pixelDifference` (`support/pixels.ts`).
  The measured difference was zero, so the spec allows none.
- Put the screen in the state the export should match before the screenshot: the export
  leaves out the selection's handles, so deselect (Escape, then poll `selectedId`).
- **A font check must read the faces.** `document.fonts.check('700 16px Inter')` and
  `fonts.load()` succeed with only the 400 face bundled: the browser uses the nearest
  weight. `compare.loadedFontWeights` lists the loaded faces themselves. A mutation
  check found this.
- An export during a drag: `compare.startDrag(from, to)`, export with the shortcut, then
  `releaseMouse()`.

## Locators: role and name first, a test id where the name isn't stable

- Default to role and accessible name. Such a locator is also a check: it only matches a
  real button, group or textbox with that name, so losing the role or the name fails a
  spec, which is an accessibility regression worth hearing about.
- Use a test id when the name is **user data, generated, or absent**: the slots (their
  labels are editable, and multi-image adds and removes them) and the canvas container.
- When a test id replaces a name, keep **one** spec that finds the element by role and
  name (`slotByName`), so that protection isn't lost.
- Every locator lives in `ComparePage`, so a renamed control is a one-line change.

## Traps met so far

- `getByRole('button', { name: 'Choose file' })` matches the hidden file input too
  (`Choose file for Expected`): use `exact: true` or the label locator.
- A slot's error is the `alert` **inside** that slot (`compare.slotError`), never a
  page-wide `getByRole('alert')`.
- `data-active="true"` marks a slot the user pressed, and nothing else.
- Parameter properties (`constructor(private page: Page)`) don't compile here
  (`erasableSyntaxOnly`), and since Playwright 1.65 field initialisers that use one
  break at runtime: assign fields in the constructor body.
- **Keys that move the caret differ by platform.** `End` and `Home` don't move the caret in
  a text field on macOS, and focusing a field leaves the caret at the start, so
  `press('End')` then `press('Backspace')` deletes nothing locally and a character on
  Linux CI. Put the caret at the end with `selectText()` then `ArrowRight`
  (`compare.pressAtEndOfLabel`), or replace the whole value with `fill`.
- A "nothing happens" assertion has nothing to wait for, so find the signal that would be
  there at once if something had happened. For a paste, a slot that took it is in
  `state.loadingSlots` in the same tick, before its image arrives: assert that's empty,
  then the names. Reading only the names can be too early to see a wrong paste.
- Each sample can show some changes and not others. `pair`, `mixed` and `retina` are all
  limited by the window's **width** at 1440x900; only `tall` is limited by its height.
  The first smoke spec's "no taller than 75% of the window" assertion held with the
  limit removed, until a `tall` case was added.
