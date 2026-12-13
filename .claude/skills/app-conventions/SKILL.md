---
name: app-conventions
description: Conventions for the app around the canvas in apps/desktop - the module tabs (Compare, Report, and later Triage), what each view mounts, the menu bar and stray pastes per view, the close check, forms and their accessible names, the two-column layout and its narrow fallback, and the Report module (its store, the redaction gate, the preview, environment auto-fill, copy and export). Use before changing App.tsx, the header or tabs, the Report screen or its stores, a form, or adding a module, a view, or anything Report exports; with canvas-conventions when a change touches both.
---

The canvas has its own rules (`canvas-conventions`). These are for everything else on the
page. Most were settled with the owner on 2026-12-13 (suite handoff, section 4) and while
building step 11(b)1; the "Traps" section records what went wrong along the way.

## Modules are tabs, and only the shown one is mounted

- `AppTabs` in the header is an ARIA tablist (arrow keys, Home, End; one tab stop).
  `store/appView.ts` holds the shown view; `tabId`/`panelId` tie each tab to its panel. The
  panel is a `div` with `role="tabpanel"` **inside** `<main>`: giving `<main>` the role
  would drop the page's main landmark, which the a11y scan and the page objects rely on.
  Only the shown tab gets `aria-controls` (the other panel isn't in the page).
- `App` mounts the shown view only. Whatever a view registers while mounted disappears with
  it: Compare's keyboard hook, slot paste listeners, `useMenuCommands`, and the Stage that
  export and the finding stub draw from (`setExportStage`). So:
  - **An action that needs Compare's canvas starts in Compare.** "Start report" lives in
    Compare's toolbar; Report's empty state sends the person there ("Go to Compare"). A
    button on another view that called `comparisonFindingStub()` would find no Stage (the
    e2e suite caught exactly this). The Stage registers only once every image is decoded,
    so a press straight after coming back says "wait" rather than capturing a blank image.
  - **Every view registers its own menu listener** (`useMenuCommands`). Without one, the
    desktop menu's Undo and Redo don't reach a text field in that view. A view with no
    canvas passes `hasImage: false` (Export and Copy go grey) and no-ops for canvas commands;
    `onOpen` is `openImagesFromMenu`, which shows Compare once files are chosen (a
    cancelled dialog leaves the person where they were).
  - **Stray intake knows the view** (`useStrayIntake`): a screenshot pasted or dropped on
    Report says it goes in Compare. A new view decides what a paste or drop means there.
    A problem in the header goes when the tab changes (a confirmation stays): "switch to the
    Compare tab" was still shown in Compare (found by an audit of #39).
  - State lives in stores, so switching tabs loses nothing. Never keep a view's state in
    component state if it must survive a switch, and never let an **unmount cleanup**
    cancel work: a card unmounts on every tab switch, not only when it's removed. Slot
    loads and refusals live in `store/slotLoads.ts` (`loadIntoSlot`); only clearing a slot
    (`abandonSlotLoad`) or removing it (`forgetSlot`, in `SlotList`) drops a load. Before
    the tabs, `ImageSlot`'s unmount cleanup discarded a load on the way, and a screenshot
    pasted just before switching to Report vanished (found by `/code-review`).
- The page title follows the view: `<View> - QA Evidence Toolkit` (`App`'s effect). The
  `h1` is the suite's name; the selected tab names the module.
- **A new module** = an `AppView` value, a tab, a view component with its own menu
  listener, a title, a decision for stray intake, and its work in the close check.

## The close check covers every module

`hasUnexportedWork()` (`store/unexportedWork.ts`) is true when Compare's work changed since
its last export or copy, **or** a report changed since it was started, copied or exported.
The report store keeps `sent` (the draft as it last went out); a new report counts as sent
as started, so opening Report and leaving isn't "work". Anything that sends a report out
(Copy Markdown now, Export at 11(b)3) calls `markSent(draft)` with the draft it was made
from, read **before** any await. Add each new store to `watchUnexportedWork`'s list.

## Report: the redaction gate is the only road out

- The draft is a plain `Finding` in `store/report.ts`; every action that changes nothing
  returns `state` itself (tested with a `subscribe` spy, as `CLAUDE.md` says).
- **Everything shown or sent is redacted.** The preview and Copy both go through
  `reportPreview(draft)` (`lib/report.ts`): `redactFinding`, then `exportMarkdown`. Never
  format a draft any other way, and never show raw draft text as "the report".
- **Copy and Export build from the store's draft at the moment of the click**, not from the
  rendered preview: the preview is deferred (`useDeferredValue`) and can be a key press
  behind.
- **The preview is text, never HTML** (owner's decision): a `<pre>` of the Markdown, with
  `previewSegments` marking each `[REDACTED:…]` in a `<mark>`. Don't add a Markdown renderer.
- The model requires a title: the preview stands in `Untitled report` (`UNTITLED`). Only
  `id` and `title` must be non-blank (`validateFinding`), so typing can't make a draft
  invalid; the preview still catches an error and shows it, with Copy disabled.
- "Start report" in Compare: a new report from the stub, or `withComparison` into the one
  started: the comparison's images replace those from Compare, everything written (title
  included, unless blank) and every other attachment stays, and the environment is kept.
- "Start report" says when markup on an empty panel was left out of the annotated image,
  as Export and Copy do (`markupLeftOut()`, asked after the stub is drawn).
- The preview highlights and counts only the placeholders the redaction **wrote**
  (`reportPreview(...).placeholders`): text shaped like one that the person pasted from an
  earlier report stays plain. The count is of the highlights (the summary repeating the
  title repeats its placeholders). Link text escapes both brackets (`\[REDACTED:…\]`), and
  `previewSegments` takes that form only as a pair, so a backslash the person wrote before
  a placeholder stays outside the mark.
- Placeholders are numbered per rule and appear in the template's order: title, summary
  (the title again while the summary is empty), environment, steps, expected, actual, notes.

## Environment auto-fill

`lib/environment.ts`: `describeEnvironment` is pure (user agent plus clues);
`detectEnvironment` reads the machine. It fills the **OS**, and in a browser the
**browser**; app version, build and URL are the tested app's, so they stay empty.
- macOS's version comes from `navigator.userAgentData.getHighEntropyValues(['platformVersion'])`
  in a browser (the user agent's is frozen at 10.15.7), and from
  `window.desktopApp.systemVersion` (`process.getSystemVersion()` in the sandboxed preload)
  in the desktop app, where the browser is left out: Electron's Chromium isn't the one being
  tested.
- A new report is filled once at start, in its empty fields. **"Use this machine"** (owner's
  choice, 2026-12-13) then sets the OS and browser to the machine's **over** what was typed,
  and says in the header what it set (`setEnvironmentFromMachine`, the store's
  `setFromMachine`); a field the machine doesn't tell (the browser, in the desktop app) and the
  tested app's fields stay. It first filled empty fields only, which did nothing visible after
  the auto-fill, and the owner took it for broken: a button must always show that it acted.

## Forms

- Fields: `TextInput` and `TextArea` (`components/TextField.tsx`), `Select`, `Button`, all
  on the design tokens. Label every field with a wrapping `<label>` or `aria-label`.
- **A group's name**: a `<fieldset>` is named by a `<legend>` only when the legend is its
  **first child**. To put an action beside the title (Environment's "Use this
  machine"), name the fieldset with `aria-labelledby` on a heading-row `span` instead, so
  the action stays outside the name. Test a group by `getByRole('group', { name })`: axe
  doesn't flag an unnamed fieldset.
- Lists without ids (steps) use the index as the key; the lint config doesn't enable
  `no-array-index-key`, so don't add a suppression for it (it would be reported as unused).

## Layout: two columns, one below 1100 px

Report is fields left, preview right, from `min-[1100px]`; below that they stack and the
page scrolls. **Sizing meant for the side-by-side layout goes behind the same breakpoint**:
`min-h-0`, `flex-1` and `overflow-auto` on the preview at every width collapsed it to one
line when stacked (26 px tall). Check both widths (1440x900 and 900x700) by measurement, not
only by eye: `scrollHeight <= clientHeight` on the preview (`ReportPage.previewShowsAllItsText`).

## Decided for the next PRs (11(b)2, 11(b)3)

From section 4 of the suite handoff; read it there before building:
- The redaction review sits beside the preview, with the match count beside Export in the
  bottom bar; each match can be kept or redacted (`redactFinding`'s `allow`), and a kept
  value is kept everywhere in that report.
- An **"Always keep" list**, saved in the app (so it outlives a report: not in the report
  store, and kept as plain data), holds exact values or email domains: test accounts, a
  staging server's IP, a test phone number. They're never redacted, and show in the review
  as kept. Credentials (`*-key`, `*-token`, `jwt`, `bearer-token`, `authorization`,
  `cookie`, `url-password`, `url-token`) can be kept for one report but never saved to the
  list. URLs are already kept whole: only a secret query value and a password in a URL go.
- HAR files: keep each entry's method, URL, status, timings, content types and sizes; no
  headers but `Content-Type`, no cookies, no bodies; redaction runs on what's left.
- Every image attachment is drawn again as a PNG on export (drops metadata, flattens SVG),
  and the review says text in screenshots isn't redacted.
- Export: the desktop app writes a folder `report-YYYY-MM-DD-HHMM/` with `report.md` and
  each attachment (a new narrow `desktopApp` call, arguments checked in the main process);
  a browser downloads the same files as one `.zip`.

## Checking it by eye

After `kit-dev:run-locally`, follow the profile's **Browser → Report check**, at both
widths and both themes, and read every screenshot: the overlapping "Use this machine"
button and the collapsed stacked preview were both found by looking, after every test was
green.

## Traps met so far

- A `<legend>` wrapped in a `div` names nothing: every group was unnamed until a component
  test looked for one by name.
- An absolutely positioned action in a fieldset is placed against its content box, below
  the legend: it landed on top of the first field.
- Playwright's Chromium device sends a Windows user agent on every OS: e2e specs assert
  that the OS field isn't empty, not what it says; the desktop suite checks it exactly
  against `sw_vers`.
