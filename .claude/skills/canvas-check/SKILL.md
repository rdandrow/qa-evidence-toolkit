---
name: canvas-check
description: Check a Compare canvas change in a real browser through the project's Playwright MCP server - load the sample images, read the Stage geometry, drive the canvas with mouse and keyboard, and verify by Konva scene-graph numbers as well as screenshots. Use after any change to the canvas, annotations, tools, text editing, undo/redo, or the toolbar, once the dev server is running (kit-dev:run-locally), and before handing the change to the owner to look at.
---

This is `kit-browser:browser-check` for the Compare canvas: a check **by hand**, for looking at a
change. Behavior that should stay checked belongs in a Playwright spec (`canvas-e2e`), which
reads the app's test state, not Konva's nodes as this skill does.

`kit-browser:browser-check` has the general rules
(read every screenshot, MCP quirks). The facts it relies on (fixtures, geometry, tool
quirks) are in `.claude/project-profile.md` → **Browser**, and the canvas rules being
checked are in `canvas-conventions`. Written at Phase 1 step 6 from the checks of steps 5(c)
and 6.

## 0. Before you start

- The dev server is running and answered its ready check (`kit-dev:run-locally`). Leave
  it running afterwards: the owner looks next.
- The `mcp__playwright__*` tools are loaded (ToolSearch `select:` them). If they aren't,
  follow the profile's fallback (stdio, or say plainly that no visual check was done).
- Acting tools (`browser_run_code_unsafe`, clicks, mouse) prompt for permission each
  call, so **batch each scenario into one `browser_run_code_unsafe` call** that acts and
  returns numbers. It's fewer prompts, and it runs the sequence without gaps between
  steps.

## 1. Open the page and load the sample pair

`browser_navigate` to `http://localhost:5173/` (or the port the dev log printed), then:

```js
async (page) => {
  await page.locator('[aria-label="Choose file for Expected"]').setInputFiles('apps/desktop/fixtures/expected.png');
  await page.locator('[aria-label="Choose file for Actual"]').setInputFiles('apps/desktop/fixtures/actual.png');
  await page.getByRole('button', { name: 'Select' }).waitFor();
  return await page.evaluate(() => {
    const s = window.Konva.stages[0]; const r = s.container().getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, scale: s.scaleX() };
  });
}
```

At 1440x900 that gives left 24, top ≈ 440, scale ≈ 0.772. A canvas point (x, y) is on
screen at (left + x * scale, top + y * scale).

**If a locator times out, take a `browser_snapshot` before anything else.** The session
can drop back to `about:blank` (seen after a long idle with HMR reloads). Then navigate
again and reload the images. Don't retry the same call.

## 2. Drive a scenario, return numbers

One call per scenario. Use role locators for the toolbar and `page.mouse` for the canvas.
Read the result from Konva, not only from pixels:

```js
async (page) => {
  const shapes = () => page.evaluate(() =>
    window.Konva.stages[0].find('.annotation').map((n) => ({ id: n.id(), x: Math.round(n.x()), y: Math.round(n.y()) })));
  const selected = () => page.evaluate(() =>
    window.Konva.stages[0].findOne('Transformer').nodes().map((n) => n.id()));
  const out = {};
  await page.getByRole('button', { name: 'Rectangle' }).click();
  await page.mouse.move(100, 500); await page.mouse.down();
  await page.mouse.move(250, 600, { steps: 5 }); await page.mouse.up();
  out.drawn = await shapes(); out.selected = await selected();
  await page.keyboard.press('ControlOrMeta+z');
  out.afterUndo = await shapes();
  return out;
}
```

Recipes:
- **Draw:** pick the tool, then `mouse.down` and a `mouse.move` with `steps` (Konva needs
  the move events), then `mouse.up`. A move shorter than `MIN_DRAG` draws nothing.
- **Move / resize:** press on the shape (or a Transformer handle) with any tool and drag.
  Positions are the node's `x()`/`y()` (its origin, in canvas px).
- **Text:** with Text, `mouse.click` empty canvas, `keyboard.type`, `Shift+Enter` for a
  line, `Enter` to commit. Measure the overlay with
  `getByRole('textbox', { name: 'Annotation text' }).boundingBox()` and compare it with the
  node's `getClientRect()`. They should match to the pixel.
- **Undo/redo:** `ControlOrMeta+z`, `ControlOrMeta+Shift+z`, and the toolbar buttons
  (`aria-disabled` when there's nothing to do).
- **Layout change:** `getByLabel('Normalization').selectOption('fit')` or a new file on a
  slot. Annotations follow their image, and undo still works on the new layout.
- **Overlays stay inside the Stage:** compare `boundingBox()` of the text hint or a panel
  with `page.locator('.konvajs-content').boundingBox()`, and try near the bottom-right
  corner.

Mind the side effects: a click on empty canvas with Text opens an editor, Escape clears
the selection, and `?` toggles the shortcuts panel.

## 3. Look at it

- `browser_take_screenshot` with `scale: "css"` and **no `filename`** (a filename
  writes into the repo root). **Read the image.** Check crisp strokes, handles on the
  selection, overlays aligned with what they cover, and nothing clipped or spilling.
- The canvas cursor doesn't show in screenshots (`cursorFor` is unit tested).
- `browser_console_messages` at level `warning`: expect no errors or warnings.

## 4. Report and hand over

- Give the numbers that prove the behavior (positions before and after, selected ids,
  matching rects), plus what each screenshot showed.
- List for the owner what to try by eye, with the dev server left running. The owner
  confirms UI changes before the PR (`CLAUDE.md`).
- Once the owner has looked, close the browser with `browser_close`. The MCP server's
  headed Chrome otherwise stays open until the session ends (it was found still open the
  next day after step 6). Leave the MCP server process alone: Claude Code started it for
  this session and stops it at exit, and killing it breaks the browser tools until a
  restart. A later browser call opens a new browser.
- Screenshots stay in `.playwright-mcp/` (git-ignored). Never commit them.
