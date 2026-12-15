---
name: canvas-conventions
description: Conventions for the Compare canvas and annotations in apps/desktop (Konva/react-konva). Covers coordinates and display scale, sizes chosen on screen, Preview-style selection, gesture handling, in-place text editing, undo/redo history, the shortcuts list, Transformer settings, hit testing, and what's testable where. Use before changing ComparisonCanvas, AnnotationLayer, the annotation model, tools, or stores, or before adding a tool, shortcut, export, or multi-image layout.
---

These rules were settled in Phase 1 step 5(a)/(b), and most came from the owner's review
in a real browser. The owner's interaction baseline is **macOS Preview's markup**: when in
doubt about how something should feel, ask how Preview does it, and confirm new
interaction choices with the owner before building them.

## Coordinates: one native canvas, displayed scaled

- The composite canvas (`computeLayout(...).canvas`) is at the images' **native
  resolution**. Annotations are stored in those canvas coordinates (`lib/annotations.ts`).
  That's what makes export at full resolution (step 7) match the screen.
- The Stage only *displays* it scaled: `displayScale(canvas, available)` (`lib/layout.ts`)
  fits the section's width and 75% of the window height, and never enlarges.
  `ComparisonCanvas` passes `scaleX`/`scaleY`, and publishes the scale to the
  `canvasView` store.
- Size the Stage in **whole pixels** (`Math.floor(canvas * scale)`). A fractional size
  makes the browser resample the canvas and blur everything on it.
- Convert pointer positions with `stage.getRelativePointerPosition()`, which undoes the
  display scale. Never use `getPointerPosition()` for annotation coordinates.

## Whole pixels, and the label band

Settled with the owner in step 7(a):
- `computeLayout` returns **whole canvas pixels** everywhere (sizes, offsets, the gap). A
  scaled image is rounded, and a letterboxed one re-centered so it stays in its cell.
  Don't add a fractional number to a `LayoutResult`: the canvas is exported at exactly
  this size, and core requires integer image sizes.
- Each image has a **label** (`store/slotLabels.ts`; "Expected" and "Actual" to start,
  up to `LABEL_MAX_LENGTH` characters, kept as typed). It's drawn on the canvas, so an
  export carries it, in a **band above the images** that `computeLayout` reserves while
  any loaded image's label has text (`layout.labels.areas`: one per image, spanning its
  cell). A
  blank label draws nothing; when every label is blank the band goes.
- The label's size follows the **images' height** (`labelMetrics`), not the window and
  not the display scale. Anything that sets the canvas's size must depend only on the
  images, the mode and the labels, or the same comparison would export at different
  sizes in different windows. (Annotation sizes are different: they're chosen on screen
  once, then stored.)
- Labels are **edited in the slot card**, in a text field where the heading was; the
  canvas only draws them (one line, centered, cut with an ellipsis, `listening={false}`).
  The slot, its file input and its preview are named after the label, or after
  `DEFAULT_LABELS` while it's blank.
- The app lays out through `layoutSlots` (`lib/slots.ts`) with the labels, never
  `computeLayout` directly: a layout without them puts the images a band too high.
- The band appearing or going is a layout change: `syncAnnotationsWithLayout` moves
  annotations with their images, and it isn't an undo step. Retyping a label moves
  nothing. A label edit itself isn't undoable from the canvas (the field has its own undo).
- Annotations can be drawn over the band, like anywhere else on the canvas. When the band
  goes they move up with the nearest image, and `reconcileAnnotations` stops them at the
  canvas's top or left edge (`ontoCanvas`), so none ends up where it can't be reached.
- **Paste and the label field:** the field keeps the focus after a rename, so a
  screenshot pasted then must still land in a slot. `useSlotPaste` takes any paste that
  holds an image and **no text**, wherever the focus is; text pasted into a text field
  is the field's. The slot claims only drags that carry files, so text can be dragged
  into the label field.

## Sizes are chosen on screen, stored in canvas pixels

- Stroke width, marker radius and font size mean "how it looks on screen when drawn".
  `finishGesture`/`previewGesture` divide them by the display scale, and the toolbar
  converts a selected annotation's width both ways (`nearestOption` for the fixed list).
- Everything about an annotation then scales with the image (strokes included), so the
  export matches the screen and resizing the window keeps proportions.
- **Don't set `strokeScaleEnabled: false`.** Konva implements it by resetting the whole
  drawing transform (display scale included; `konva/lib/Context.js`, `_stroke`), so strokes
  end up in screen pixels while everything else is in canvas pixels.

## Model: geometry relative to an origin

- Each annotation has an origin (`x`, `y`), where its Konva node sits. Geometry is relative
  to it (rect and text: top-left; ellipse and marker: center; arrow and freehand: first
  point). `AnnotationLayer` renders each one as a `Group` at the origin, with the body
  drawn from 0,0.
- So a drag is `moveTo(id, node.x(), node.y())`, and a resize is
  `transform(id, {x, y, scaleX, scaleY})` from the Transformer, after which the node's
  scale is reset to 1. A resize scales geometry, not stroke width.
- Normalize `-0` in scaled geometry (`clean` in `lib/annotations.ts`; see `CLAUDE.md`).

## Interaction: Preview-style direct manipulation

- **With any tool**, pressing an annotation selects it (Konva drags it), and pressing a
  Transformer handle is left to the Transformer.
- Pressing empty canvas clears the selection. With a drawing tool it also starts a
  gesture, and the finished shape is **selected** so it can be adjusted at once. A stray
  click (under `MIN_DRAG`) creates nothing.
- The selection and its handles show with any tool. The Select tool is the default, a mode
  where a press never draws.
- One exception, asked for by the owner in the UI polish review: with the **text tool**, a
  *click* inside a rectangle or an ellipse starts text there (`typesInside`). The press
  still selects the shape, so a *drag* moves it: Konva's `dragstart`, bubbling to the Stage
  (`onMoveStart`), drops the click and selects what moves. A click there that ends a text
  edit leaves the new text selected, as on empty canvas. The text is an annotation of its
  own; it doesn't move with the shape. A click on the shape's outline types too.
- Konva hits a rectangle or an ellipse anywhere inside it, so text boxed after it was typed
  is covered. `textUnder` looks through those shapes: double-clicking such text, with any
  tool, edits it, and a click with the text tool selects it instead of starting more over it.
  A drag there moves the shape, which is what Konva hit.
- Cursor (`cursorFor`): move over an annotation and while one is dragged, a text I-beam
  where a click with the text tool would start typing (inside those shapes too), a crosshair where another drawing tool would draw and throughout a
  drawing, and the default arrow otherwise.
- Drawing moves and the release are heard on the whole window. A drag that leaves the
  canvas keeps following the pointer, clamped to the edge (`clampPoint`), until it's
  released. Escape, `pointercancel`, a context menu or the window losing focus cancels a drawing (Escape
  also clears the selection). Delete or Backspace removes the selection, except while
  typing in a text field (selects, color pickers and buttons don't block it) or while the
  canvas is hidden. Only the primary button counts.
- Pointer thresholds are in **screen** px, like sizes: `MIN_DRAG` is divided by the display
  scale (gesture points are in canvas px), and `hitStrokeWidth` makes lines at least
  `HIT_STROKE` screen px wide to grab, and never narrower than the stroke.
  `limitResize`'s `MIN_SIZE` is already in screen px, because Konva's `boundBoxFunc`
  works in absolute coordinates.
- Annotations follow the image they were drawn on (`lib/annotationPlacement.ts`, run by
  `store/annotationLayoutSync.ts`, started in `main.tsx`). When an image is added,
  replaced, cleared or removed, or the normalization mode changes, each annotation is
  assigned to the image or empty panel it **overlaps most** (or, touching none, the
  nearest one):
  - on an image that's still there, it moves and scales with it (stroke, radius and font
    included), so a mode switch never drops anything
  - on an image that was replaced, cleared or removed with its slot, it's dropped
    (including one crossing the divider that's mostly over that image), and undo doesn't
    bring it back; the rest stays, so re-capturing "Actual" keeps the markup on "Expected"
  - on an empty panel, it stays when the panel's image arrives and goes when the slot is
    removed. An export leaves the panel out, and whatever is drawn over it too
  - a stretch scales a stroke, a marker and text by the geometric mean of both scales, so
    stretching back restores their size
  - text is placed by its origin, since its rendered size isn't known outside Konva

  The image-slots store itself knows nothing about annotations.

## Text: edited in place by an HTML textarea over the Stage

Settled with the owner in step 5(c):
- With the text tool, a **click** on empty canvas, or inside a rectangle or an ellipse,
  opens the editor at that point, which becomes the text's top-left corner. Double-clicking existing text, with any tool,
  edits it. Enter (or leaving the field) commits, Shift+Enter adds a line, and Escape
  cancels: new text is dropped, and an edit leaves the text as it was. Committing
  empty or whitespace-only text adds nothing, or deletes the existing text. Trailing
  blank lines and spaces are trimmed (they'd make the text's box taller than it looks).
- Text has a fixed starting size (`DEFAULT_FONT_SIZE` on screen) and is resized with
  the corner handles. Stroke width doesn't apply, so the toolbar disables it for the
  text tool and for selected text. There's no font-size control yet.

How it's built:
- The session (`editing`, `draft`) lives in `store/textEditor.ts`. Nothing reaches the
  annotations store until `commit`, which is **idempotent** (a no-op when idle), because
  Enter, blur, a canvas press and a layout change can each end the same edit.
- `TextEditor` (plain DOM, tested with Testing Library) is a sibling of the Stage inside
  a `relative` wrapper at the Stage's top-left. `textEditorPlacement` (`lib/textEditing.ts`)
  gives its position and size in **screen** px (canvas px times the display scale).
  Konva's `Text` and the textarea share `TEXT_FONT_FAMILY` and `TEXT_LINE_HEIGHT`, with
  no padding or border, so the text doesn't shift when editing starts or ends.
- The editor opens on **release**, not on the press: the press's own default focus
  change would blur, and so commit, an editor opened during it.
- While an edit is open, a canvas press commits it first (`useAnnotationDrawing`). On an
  annotation, the press then selects it as usual (Konva drags it). On empty canvas it
  ends there (a click away), unless the editor was new and still empty: then the press
  acts as usual, so a second click, or a double-click, moves the editor there.
- The text being edited is hidden on the canvas, with no Transformer.
- Only a blur **inside the page** commits (`document.hasFocus()`): switching to another
  app blurs the field too, and committing then could delete text the user just cleared
  to retype.
- `syncAnnotationsWithLayout` commits an open edit before it places annotations,
  because a dropped file changes the layout without blurring the editor.
- Enter and Escape during an input-method composition (`isComposing`) belong to the
  composition: they neither commit nor cancel.

## Undo and redo

Settled with the owner in step 6:
- History covers the **annotation list** only. `trackAnnotationHistory`
  (`store/annotationHistory.ts`, started in `main.tsx`) subscribes to the annotations store
  and records the list before every change, so any new action is undoable with no extra
  wiring. Selection isn't a step; undo restores through `replaceAll`, which keeps the
  selection if its annotation still exists. 100 steps (`HISTORY_LIMIT`).
- So **every store action that changes nothing must return `state`** (see `CLAUDE.md`):
  a fresh array, even an equal one, records a no-op undo step.
- Layout changes are **not** steps. `syncAnnotationsWithLayout` calls
  `rebase(update)`, which re-places the current list and every saved step through
  `reconcileAnnotations` without recording. Annotations dropped with a replaced image
  stay gone from history too.
- A write that shouldn't be recorded goes through the history store's own `apply`
  (undo, redo, rebase). Don't add another way to bypass recording.
- ⌘Z / ⇧⌘Z (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y elsewhere) are in `useAnnotationKeyboard`, and
  left to the field while typing (the textarea's own undo). The toolbar's Undo/Redo
  buttons blur an open text edit, which commits it first; undo then removes it.
- **Shortcuts are listed for users** in `lib/shortcuts.ts` (the "?" panel and the text
  editor's hint). Add a new shortcut there too, with Apple and non-Apple labels. The panel is
  one list for the whole app: Report's ⌘S has a group of its own there.

## Transformer settings and hit testing

- Use `transformerOptions(kind)` and `boundBoxFunc={limitResize}`:
  - no rotation (it isn't modeled)
  - no flipping for text (the origin can't be corrected without the rendered size)
  - proportional, corner-only handles for markers and text
  - `ignoreStroke`
- Konva's Transformer anchors cancel only **drag** events. A pointerdown on a handle still
  bubbles to the Stage, so the Stage handler must detect it
  (`target.findAncestor('Transformer')`, which matches by `className`) and not treat it as
  an empty-canvas press.
- Find the annotation under the pointer with
  `target.findAncestor('.annotation', true)?.id()` (`ANNOTATION_NAME`).

## Where logic lives, and how it's tested

- The press-move-release flow lives in `lib/useAnnotationDrawing.ts`, gesture and
  Transformer rules in `lib/annotationTools.ts`, and the model in `lib/annotations.ts`, all
  unit tested. Konva components only convert events into a `CanvasPress` or a point, and
  render.
- Hooks that need the DOM (`useAvailableSize`, `useAnnotationKeyboard`) are tested with
  `renderHook`. jsdom lacks `ResizeObserver`, so stub it (see `useAvailableSize.test.ts`).
- What the Konva components wire up (a press becoming a shape, drag end, transform end,
  double-click to edit, the whole-pixel Stage) is covered by the Playwright suite
  (`apps/desktop/e2e`, the `canvas-e2e` skill): a change there needs a spec, or a changed
  one. Specs read the app through `store/testState.ts`; add a field there when a spec
  needs to see something new, and never rename one without updating `e2e/`.
- Rendering fidelity (crisp strokes, handles following the pointer, cursors) is still
  checked by eye: `kit-dev:run-locally`, then `canvas-check`, or the profile's fallback
  (Browser → Tool quirks) when no browser tools are available. The pixel checks compare two
  images from the same run: an export against the screen (`e2e/export.spec.ts`), two exports
  (`multiImage.spec.ts`), and the label band before and after an edit (`labels.spec.ts`).

## Slots and empty panels

Settled with the owner for multi-image:
- Two to four images in one row. "Expected" and "Actual" always stay; "+ Add image" adds
  "Image 3" and "Image 4", each with a Remove button. Removing one forgets its label.
- The canvas shows from the first image on. Each missing image has an **empty panel** the
  size of the first loaded image's cell, with the slot's prompt. A file dropped on a panel
  goes to its slot (`lib/slotDrop.ts`); dropped elsewhere on the canvas it's ignored.
- An export, a copy and the finding stub **leave empty panels out**.

How it's built:
- `lib/slots.ts` owns the slots: ids `A` to `D` (`SLOT_IDS`), in that order always. In
  the `imageSlots` store a key means the slot is on the page and null that it's empty, so
  go through `slotIds(slots)`, never `Object.keys` (a re-added slot's key comes last).
- `computeLayout` takes a list with null for a missing image and returns `cells` and
  `images` (null where missing) in the same order. **A missing image must never change
  the others but to move them sideways** (so its label alone reserves no band): the export is the native render with the panels' columns cut out
  (`exportStrips`, `drawStrips`), which is right only while that holds.

## The page around the canvas

The module tabs, other views, forms and the Report module are in `app-conventions`.

Settled with the owner in the UI polish pass (reference: macOS Preview):
- One header (the suite's name, the module, messages, "?"), the slots as compact cards, one
  toolbar of icon buttons, then the canvas. Every icon button has an `aria-label` and a
  tooltip, with its shortcut where it has one (`withShortcut`).
- Light and dark follow the system. The canvas, and so an export, is the same in both:
  nothing drawn on the Stage may read a theme token.

How it's built:
- **Messages** go through `store/notice.ts` and show in the header (`Notice`), where they
  can't move or cover the canvas. A confirmation goes by itself; a problem stays until it's
  dismissed, or the user changes the images or the mode. An error about one slot's file stays in its card.
- **A drop or paste no slot takes** is caught by `useStrayIntake` (mounted in `App`), which
  says where it should go. A handler that takes a drop must call `preventDefault` on it, and
  one that doesn't must not: that's how the guard tells. Left alone, the browser opens the
  file in place of the app.
- **The shortcuts panel** takes the focus and gives it back, and the canvas shortcuts are
  `paused` while it's open (`store/shortcutsHelp.ts`). A press or focus inside
  `data-keeps-paste-target` doesn't end a pressed slot's turn: the panel says to click a slot
  and then paste.

## Export, copy and the font

Settled with the owner in step 7(b):
- **A PNG is encoded with `toDataURL`, never `toBlob`** (`canvasToPng`). Chromium's `toBlob`
  encodes a PNG in the page's idle time, and when it gets none it waits out its own time
  limit: in the desktop app about one export in twenty made soon after another took 6.7 s
  for an image that takes 7 ms, with nothing shown meanwhile (measured 2026-12-15, Electron
  45; it was CI's flaky "says nothing when the Save dialog is cancelled"). Encoding at once
  costs 5 ms at 1804x600 and 68 ms at 11520x1800. The finding stub and the report's images
  already used `toDataURL`.
- "Export PNG" (⌘S) and "Copy image" (⇧⌘C) are in the annotation toolbar and the
  shortcuts list. They work while typing in a text field too (no field uses those keys).
  The file is `comparison-YYYY-MM-DD-HHMM.png`, local time.
- The gap and letterbox areas are **white**, on screen and in the image.
- Everything on the canvas is drawn in **Inter** (`CANVAS_FONT_FAMILY`, bundled with
  `@fontsource/inter`, weights 400 and 700). Set `fontFamily` on every Konva `Text`,
  markers included: Konva's default is Arial. A new weight needs its CSS imported in
  `main.tsx` and an entry in `CANVAS_FONT_WEIGHTS`. `main.tsx` renders only after
  `loadCanvasFont()`, because a canvas doesn't redraw when a font arrives.

How it's built:
- `ComparisonCanvas` registers its Stage with `setExportStage` (`store/comparisonExport.ts`),
  a module variable, never store state, once every image is decoded. Export, copy and the
  finding stub all go through `renderComparison()`.
- A browser canvas has a largest size (65,535 px a side, 16,384² in all, measured in
  Chromium), past which it comes out blank. `renderComparison` refuses those and names the
  modes that fit (`tooLarge`). Empty panels don't count: the kept strips are drawn one by one. Intake has no limit of its own: four 5K captures work.
- `markupLeftOut()` says whether an export drops markup drawn on an empty panel, for the
  message. It reads the Konva nodes, because only they know how wide text is.
- `renderAtNativeSize` (`lib/canvasExport.ts`) hides every `Transformer` and every node
  named `NOT_EXPORTED_NAME`, sets the Stage's scale to 1, draws `layout.canvas`'s exact
  size, and restores everything in the same task (Konva draws on the next frame, so the
  screen never shows it). Something new that shows on screen but isn't part of the image
  gets `name={NOT_EXPORTED_NAME}`.
- An open text edit is committed first, with `KonvaRenderer.flushSyncFromReconciler`.
  `AnnotationLayer` subscribes to the stores under react-konva's own reconciler, which
  `react-dom`'s `flushSync` doesn't flush: with it, the export missed the new text.
- Copy hands `ClipboardItem` the PNG still being encoded (a promise), so the write starts
  inside the user's gesture.

## Known limits (deliberate, for now)

- A new shape can't be started on top of an existing one (the press grabs it), as in
  Preview. Text can: see **Interaction**.
- Arrowheads add a little padding to an arrow's resize box, so arrow resizes can land
  slightly short.
- While a resize handle is dragged, the stroke stretches with the shape until release.
- An annotation that crosses the divider moves with whichever image it overlaps most, so
  after a layout change its far end may no longer point at the same spot on the other
  image.
