# Splitshot: A/B Screenshot Comparison Tool

**Implementation handoff** | Originally the `splitshot` repo, now the **Compare** module of QA Evidence Toolkit (`rdandrow/qa-evidence-toolkit`, `apps/desktop`) | Platform: macOS | Status updated: December 12, 2026

> **Status:** this is the original product spec, and it still defines what Compare does
> (features, acceptance criteria, risks). Build steps 1 to 6 are done (section 8), and step 7 except packaging. Since
> Splitshot became one module of a suite, the [suite handoff](suite-handoff.md) takes
> precedence where they differ. In particular, the remaining Compare work and its order
> are in suite-handoff §7.1 and Phase 1 of §10, the shell is in the monorepo, in
> `apps/desktop/electron` (suite-handoff §4 and §5.1), and testing adds Playwright
> (suite-handoff §11).

## 1. Overview

Splitshot is a macOS desktop GUI app for QA teams. When a tester sees a discrepancy between two versions of software (expected vs. actual, build 1.2 vs. build 1.3, staging vs. production), they add two screenshots, the app normalizes them to the same size, shows them side by side, lets the tester annotate the differences, and exports a single side-by-side PNG to attach to a bug ticket.

## 2. Goals and non-goals

**Goals**

- Fast capture-to-ticket workflow: paste or drop two screenshots, annotate, export or copy.
- Automatic resizing so both images share the same format without distorting them by default.
- In-app annotation on top of the combined image.
- Runs as an installed desktop app, works offline.

**Non-goals for v1**

- Cloud sync, accounts, or shared team history.
- Video comparison.
- ~~Multi-image (more than two) comparison.~~ Moved into scope by the owner on 2026-12-04: comparing three or more images (for example a Figma mock with iOS and Android screenshots) is required before Compare is complete. Done since: see the suite handoff, section 7.1 and the Phase 1 note in section 10.
- Full image editing (cropping tools, filters, retouching).

## 3. Core features (MVP)

1. **Add screenshots** to slot A and slot B via clipboard paste, drag-and-drop, or file picker.
2. **Auto-resize** with selectable normalization mode:
   - Match height (default)
   - Match width
   - Fit within a fixed canvas with letterboxing
   - Stretch (off by default, since distortion can hide or create discrepancies)
3. **Side-by-side layout** with editable labels (for example "Expected" / "Actual", or build numbers).
4. **Annotations** on a layer above both images, able to span the divider:
   - Rectangle, ellipse, arrow, text, freehand, numbered markers
   - Color and stroke width options
   - Select, move, resize, delete
   - Undo / redo
5. **Export** the flattened composite as a full-resolution PNG, either as a file download or copied to the clipboard.

## 4. Post-MVP features (prioritized)

1. **Diff mode:** highlight pixel differences automatically using `pixelmatch`. Likely the highest-value add-on for QA.
2. **Overlay slider:** drag a divider to reveal A over B.
3. **Metadata stamping:** auto-add timestamp, filenames, and build or environment labels to the export.
4. **Save and reopen projects:** serialize the canvas state to JSON.
5. **Global capture hotkey:** region capture straight into slot A or B (desktop shell feature).
6. **Integrations:** attach directly to Jira or GitHub issues (would require a small backend or API tokens).

## 5. Recommended tech stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Language | TypeScript | Helps with canvas and annotation state. |
| UI framework | React | Only handles toolbar, panels, and settings. |
| Build tool | Vite | Fast dev loop. |
| Canvas and annotations | Konva.js via `react-konva` | Layered objects, transform handles, hit detection, export via `stage.toBlob()`. Fabric.js is a viable alternative. |
| State | Zustand | Keep canvas state in a serializable store to support undo/redo and save/load. |
| Styling | Tailwind CSS, optionally shadcn/ui | Quick, clean UI. |
| Diff | `pixelmatch` | Post-MVP. |
| Desktop shell | Electron | Wraps the same web app; built-in screen capture and global shortcuts. |
| Packaging | electron-builder | macOS installer (.dmg), signing and notarization, auto-update. |

## 6. Architecture notes

- **Keep the web app and shell separate** so the web app can still run standalone in a browser for fast iteration and testing. *(Now: both are in `apps/desktop`, with the shell in its own `electron/` folder, and the web app never imports it.)*
- **Layers on the Konva stage:** (1) background, (2) image A, (3) image B, (4) annotations. Annotations sit on top so they can cross the divider.
- **Resize logic** should be a pure function (input: two image dimensions plus mode, output: target dimensions and positions) so it is easy to unit test.
- **Export at native resolution**, not at on-screen zoom level. Use a pixel ratio so annotations stay crisp.
- **State shape** should be plain serializable data (images as data URLs or file references, annotations as a list of typed objects). This gives undo/redo and project save/load almost for free.
- **Clipboard:** use the browser Clipboard API during web development; switch to native clipboard access in the desktop shell if image handling proves unreliable.

## 7. Decisions

| Decision | Choice | Why |
| --- | --- | --- |
| UI framework | React | Team preference; largest Konva community and example base via `react-konva`. |
| Desktop shell | Electron | JS/TS only, fastest route, identical Chromium rendering, built-in screen capture and global shortcuts. Accepts a ~100+ MB install. |
| Target OS | macOS only | No Windows or Linux testing needed; macOS signing and notarization still required. |
| Repo name | ~~`splitshot`~~ → `qa-evidence-toolkit` | Renamed when Splitshot became the Compare module of the suite. Splitshot remains the module's product name. |

## 8. Suggested build order

1. ✅ **Scaffold** the project (Vite + TypeScript + chosen framework + Tailwind + Konva).
2. ✅ **Image intake (#1):** paste, drag-and-drop, and file picker into slots A and B.
3. ✅ **Resize and layout (#2):** implement the normalization modes and the side-by-side canvas.
4. ✅ **Annotation tools (#17, #19, #20):** shapes, text, freehand, numbered markers, selection and transform, color and stroke options.
5. ✅ **Undo / redo (#21)** on top of the serializable store.
6. ✅ **Export (#28):** PNG file and copy to clipboard.
7. **Wrap in the desktop shell:** native open/save dialogs, window behavior, packaging. Done in #35 except packaging (suite-handoff §12).
8. **Desktop extras:** global capture hotkey, auto-update, code signing.
9. **Post-MVP:** diff mode, overlay slider, metadata stamping, project save/load.

## 9. Acceptance criteria for MVP

- A user can paste or drop two screenshots and see them side by side within a couple of seconds.
- Both images are normalized to a consistent size in the selected mode, with no distortion in the default mode.
- A user can add, move, resize, and delete at least rectangle, arrow, text, and numbered-marker annotations, and undo/redo any change.
- Exported PNG matches what is on screen, at full resolution, including annotations and labels.
- "Copy to clipboard" produces an image that pastes correctly into a Jira ticket and Slack.
- The app installs and runs offline on macOS.

## 10. Risks and things to watch

- **Mismatched aspect ratios:** very different screenshot sizes (for example desktop vs. mobile) can make letterboxing or match-height results awkward. Test with extreme cases early.
- **High-DPI screens:** screenshots from retina displays can be very large; watch memory use and export performance.
- **Clipboard image handling** can differ between the browser during development and the Electron shell; test paste and copy early on macOS.
- **Screen Recording permission (macOS):** Electron's screen capture, used by the global capture hotkey, requires the user to grant Screen Recording permission on first use. Plan a first-run prompt or setup note so testers aren't confused by a blank capture.
- **Code signing and distribution:** macOS installers need Apple signing and notarization to avoid Gatekeeper warnings; budget time for this.

## 11. Testing approach

- Unit tests for the resize and layout function and for state/undo logic.
- Manual cross-platform checks for clipboard paste, copy, and export fidelity.
- A small set of reference screenshot pairs (similar, very different aspect ratios, high-DPI) used for regression checks.
- *(Now: the suite adds Playwright end-to-end checks for canvas rendering and export fidelity; see suite-handoff §11.)*

## 12. Next step for the implementer

~~Start with steps 1 to 3 of the build order to get a working paste-resize-view loop before investing in annotation tooling.~~ Done. The paste-resize-view loop works. Annotation tooling, undo and redo, export and the desktop shell (steps 4 to 7, except packaging) are done too. What's next, and in what order, is in the suite handoff's section 10.
