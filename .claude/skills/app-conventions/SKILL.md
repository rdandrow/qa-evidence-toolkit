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
    desktop menu's Undo and Redo don't reach a text field in that view. Each passes its `view`
    and `canExport`, which the shell turns into the menu (`setMenuState`: File > Export is named
    for the tab, and Copy is Compare's), and no-ops for the commands it doesn't have;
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
The report store keeps `sent` (the draft as it last went out) and `sentKept` (the values kept
in it then); a new report counts as sent as started, so opening Report and leaving isn't
"work", and a value kept or redacted again since is. Anything that sends a report out (Copy
Markdown, Export) calls `markSent(draft, kept)` with what it was made from, read **before** any
await. The saved safe list isn't report work: changing it asks nothing on close. Add each new store to `watchUnexportedWork`'s list.

## Report: the redaction gate is the only road out

- The draft is a plain `Finding` in `store/report.ts`; every action that changes nothing
  returns `state` itself (tested with a `subscribe` spy, as `CLAUDE.md` says).
- **Everything shown or sent is redacted.** The preview, Copy and Export all go through
  `reportPreview(draft, choices)` (`lib/report.ts`): `redactReport`, then `exportMarkdown`.
  `choices` is this report's `kept` and the saved list (`savedList()`). Never format a draft
  any other way, and never show raw draft text as "the report".
- **Copy Markdown says "Copied" on itself** for `COPIED_FOR_MS` (2 s) once the clipboard took it
  (owner, 2026-12-14), only when `copyReportMarkdown` returns `true`, at the same width (both labels
  share one grid cell). The header's notice still says it, for screen readers: alone, it was
  across the window from the button and missed. Compare's "Copy image" does the same, after the
  button, the key or the menu. Both are `CopyButton` with `useCopied` (`lib/useCopied.ts`): the
  view calls `clearCopied` when a copy starts and again when it fails, and `markCopied` once it
  succeeded, so a copy that didn't start at the button still shows on it, and a second copy that
  fails doesn't leave the first one's "Copied" beside the error (found by `/code-review`). Clearing
  at the start alone isn't enough: a first copy still at work can succeed after the second started,
  and then the second fails (found by the #41 audit). A new copy button uses the pair.
- **Copy and Export build from the store's draft at the moment of the click**, not from the
  rendered preview: the preview is deferred (`useDeferredValue`) and can be a key press
  behind.
- **The preview is text, never HTML** (owner's decision): a `<pre>` of the Markdown, with
  `previewSegments` marking each `[REDACTED:…]` in a `<mark>`. Don't add a Markdown renderer.
- **The preview shows every text file an export writes** (owner, 2026-12-14): a log or HAR is a
  file of its own that report.md only links, so once one is attached the preview gets a "Files"
  tablist (report.md first, then each `reportPreview(...).files` entry of kind `text`), each
  redacted and highlighted the same way, and its count names the file shown. Without it the
  review listed values the person couldn't see in context, and the preview said "Nothing
  redacted" beside "2 redacted" in the bottom bar. Images stay links. At the wide layout the
  preview fills its column whatever file is shown (`min-[1100px]:flex-1` on the section), so
  switching to a short log doesn't shrink it.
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

## The redaction review and the safe list

Owner's decisions (suite handoff, section 4, 2026-12-13 and 2026-12-14):
- **Two readings** (`redactReport`, `lib/redactionReview.ts`): the report is found once with
  nothing kept, so the review can list what's kept too, then redacted again with the kept
  values as `redactFinding`'s `allow`. Only **exact values** go to `allow`: a domain on the
  list is turned into the addresses this report holds at it, so a list entry can't reach past
  the rules it's for (`allow` itself doesn't know rules).
- **Readings repeat** until what's kept stops changing (at most `MAX_READINGS`): keeping a
  value can let one inside it be found (an email in a kept Cookie header), and that one can be
  kept too. A row says kept only for a value the last reading was made with, so the review and
  the export never disagree (found by `/code-review`, twice).
- **Encoded addresses** (`qa%40example.test`, as a HAR's URLs hold them) are emails like any
  other: `emailDomain` reads `%40`, so a saved domain keeps them too.
- **What may be saved** is decided by rule (`canSave`): `email`, `ipv4`, `ipv6`, `phone`. A
  value found by any other rule (keys, tokens, JWTs, cookies, Authorization, URL passwords,
  `custom`) is a credential: Keep for this report, never the list, and the store refuses it
  too (`keepValue`). A value found by two rules is saveable only if both are.
- **The review** sits above the preview. One row per value (not per match), in the report's
  order, with its rule in words (`ruleName`), its count, and its placeholder while redacted. A
  credential shows `shortened` until its eye button is pressed (component state: it hides again
  when Report remounts, on purpose). A row on the list says "On your safe list" and offers "Remove from
  safe list" (by value or `@domain`, `listedBy`); the "Safe list (n)" disclosure lists every
  entry, including ones this report doesn't hold. The review says text in screenshots isn't
  redacted.
- **Named for scope, not time** (owner, 2026-12-14): "Add to safe list", "On your safe list",
  "Remove from safe list", "Safe list (n)". "Always keep" read as permanent, though one click
  undoes it. In code the store is still `keepList`.
- **One "Add to safe list" per row; an email asks which** (owner, 2026-12-14): "This address" or
  "Everyone at @domain", with Cancel and Escape (`AddToSafeList`). Two buttons side by side
  ("Add to safe list", "Add @domain to safe list") looked like the same action when the report
  held one address at that domain. The choice opens in the row's own line, not a dropdown: the
  review's list scrolls and would cut a dropdown off, and the row keeps its height. An IP address
  or phone number has one scope, so its button saves at once.
- **A row keeps its height** whatever it offers: its first line is `min-h-control`, as tall as
  the Keep button, so a listed row (no button) doesn't shrink the review and move the preview
  (owner's screenshots; `reportExport.spec.ts` measures it).
- **Three counts, three words**, so none reads as another: the review's header ("3 found"), the
  bottom bar beside Export ("2 redacted, 1 kept", by value), and the preview's header (the
  highlights it shows, by placeholder).
- The list is a persisted Zustand store (`store/keepList.ts`, `localStorage`, versioned), read
  back through `readSavedList`, which keeps only strings: storage is input.

## Logs, HARs and export

- **Text attachments** come from "Add log" (a paste box, or a `.log`/`.txt` file), "Add HAR"
  (a `.har` file), or a drop on Report (`ReportView`'s `onDrop`, before the page's stray
  intake: a drop holding a log or HAR is handed whole to `addReportFiles`, so anything else in
  it is told why; screenshots alone are left to stray intake). `lib/reportFiles.ts` decides
  what a file is and refuses one over `MAX_TEXT_BYTES` (2 MB, the owner's choice), a HAR measured
  once trimmed by core's `trimHar`. A report holds at most `MAX_ATTACHMENTS` (255: the
  desktop app saves `report.md` and 255 more); adding past it says so and names what was left
  out.
- **Export** (`exportReport`): read the draft, `kept` and the list at the click, draw every
  image again (`withPngImages`, which also renames a `.jpg`/`.svg`… to `.png` so the
  Markdown's links match), then `reportPreview` and `reportFileList` (`report.md` first). The
  desktop app writes a folder through `desktopApp.saveReport` (the main process checks every
  name and refuses a folder that's already there); a browser downloads `report-….zip`
  holding the same folder. `encodePng` needs a real canvas: it's covered end to end only.
- **⌘S exports whichever tab shows** (owner, 2026-12-14). In the desktop app the File menu's
  item is named for the tab ("Export PNG…", "Export Report…": the labels are the shell's,
  `EXPORT_LABELS` in `electron/menu.ts`) and is on while the tab can export: Report says
  `canExport` once there's a report whose preview can be made, the same test that enables its
  buttons. In a browser `useReportKeyboard` hears the key while a report is on screen (taking it
  and doing nothing while the preview can't be made), and leaves it to the browser before one
  is started, as Compare does with no image. It works while typing in a field.
  The menu's Copy (⇧⌘C) stays Compare's: Report's copy is Copy Markdown, with no key.
- **A new module's export** is three things: its `view` in `MenuView` and `EXPORT_LABELS`, its
  `canExport`, and a window key hook for browsers, listed in `lib/shortcuts.ts`.

## Checking it by eye

After `kit-dev:run-locally`, follow the profile's **Browser → Report check**, at both
widths and both themes, and read every screenshot: the overlapping "Use this machine"
button and the collapsed stacked preview were both found by looking, after every test was
green.

## Traps met so far

- **A button that leaves when it's pressed takes focus with it.** Keep, "Add to safe list" and
  the Remove buttons each unmounted on their own press, and `document.activeElement` was the
  page's body afterwards: every test passed, since none asked where focus was. Keep one element
  for a control that only changes its word (Keep/Redact), and when the control really goes, move
  focus to what the row offers next, in a layout effect on the row's item (the review is a key press
  behind the click), and only while nothing else has focus. The next review ends the wait
  whatever it shows: waiting for the row's state to change left the wait open after a press that
  changed nothing, and a later change pulled focus to the wrong row (`/code-review` of the fix).
  Test it with `toHaveFocus()` after each action (found by an audit of #40).
- **A HAR is redacted as JSON, not as text.** `redactFinding` reads it through core's
  `jsonText` (`redaction/jsonShape.ts`): the rules read what its strings say (each escape as
  its character), with a key still beside its value, and only the insides of strings, and
  whole numbers, are replaced, at the positions in the file as written. So a match's `value`
  is the same one a field would give. Anything else that's JSON and must stay so after
  redaction goes the same way. Two other ways were tried on this branch and dropped: each
  string redacted alone (13 times slower, and rules that read a key with its value stopped
  matching), and the written text redacted with matches trimmed at escapes (the rules read an
  escape's letter as text, and three rounds of edge cases followed).
- **The page itself never scrolls; its panels do.** An absolutely positioned element with no
  positioned ancestor (a hidden file input, `sr-only`) is placed against the page, outside a
  scrolling panel's clipping: Report's "Choose a HAR file" input sat below a short window and
  the page scrolled from the gap between the columns (owner saw it). The form column is
  `relative`; `report.spec`'s "in a short window" checks `report.pageScrolls()` is false.
- A `<legend>` wrapped in a `div` names nothing: every group was unnamed until a component
  test looked for one by name.
- An absolutely positioned action in a fieldset is placed against its content box, below
  the legend: it landed on top of the first field.
- Playwright's Chromium device sends a Windows user agent on every OS: e2e specs assert
  that the OS field isn't empty, not what it says; the desktop suite checks it exactly
  against `sw_vers`.
