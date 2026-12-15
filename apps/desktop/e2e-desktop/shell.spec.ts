import { execFileSync } from 'node:child_process'
import { readdir, readFile, rm } from 'node:fs/promises'
import { pair, trio } from '../e2e/data/samples'
import { PNG_SIGNATURE } from '../e2e/data/reportFiles'
import { pngSize } from '../e2e/support/pixels'
import { EXPORT_LABELS } from '../electron/menu'
import { expect, test } from './fixtures'

test('opens Compare in a window, and compares and annotates two images', async ({ shell, compare }) => {
  await expect(shell.window).toHaveTitle('Compare - QA Evidence Toolkit')
  await compare.loadPair(pair)
  await compare.selectTool('Rectangle')
  await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })

  await expect.poll(async () => (await compare.state()).annotations.map((a) => a.kind)).toEqual(['rect'])
})

test('loads its scripts, styles, fonts and images past its own security policy', async ({ shell, compare }) => {
  const errors = await shell.errorsWhileLoading()
  await compare.loadPair(pair)

  expect(errors).toEqual([])
  expect((await compare.fontFaces('Inter')).filter((face) => face.status !== 'loaded')).toEqual([])
})

test('leaves the comparison alone while a dialog has the keyboard', async ({ shell, compare }) => {
  await compare.loadPair(pair)
  await compare.selectTool('Marker')
  await compare.clickCanvas({ x: 400, y: 300 })
  await expect.poll(async () => (await compare.state()).undoSteps).toBe(1)
  await shell.openSaveDialog(() => compare.exportButton.click())

  await shell.chooseMenuItem('undo')
  await shell.chooseMenuItem('shortcuts')
  // Time for either to have reached the page, if it had been sent.
  await compare.canvasPainted()

  await expect(compare.shortcutsPanel).toBeHidden()
  expect((await compare.state()).annotations).toHaveLength(1)
})

test('keeps the page to itself: no Node, no network, no other windows or sites', async ({ shell, compare }) => {
  await compare.loadPair(pair)

  expect(await shell.pageReach()).toEqual({
    address: 'app://compare/',
    secureContext: true,
    node: false,
    networkStoppedBy: 'connect-src',
    clipboardRead: false,
    popup: false,
  })
  expect(await shell.windowCount()).toBe(1)

  expect(await shell.stopsLeaving()).toBe(true)
  expect((await compare.state()).layout).not.toBeNull()
})

test('exports from the menu to where the Save dialog says', async ({ shell, compare }, testInfo) => {
  const file = testInfo.outputPath('ticket-42.png')
  await expect.poll(() => shell.menuItemEnabled('export')).toBe(false)
  await compare.loadPair(pair)
  await expect.poll(() => shell.menuItemEnabled('export')).toBe(true)
  await shell.answerSaveDialog(file)

  await shell.chooseMenuItem('export')

  await expect(compare.exportStatus).toContainText('Saved ticket-42.png')
  const { layout } = await compare.state()
  expect(pngSize(await readFile(file))).toEqual(layout?.canvas)
})

test('says nothing when the Save dialog is cancelled', async ({ shell, compare }) => {
  await compare.loadPair(pair)
  await shell.answerSaveDialog(null)

  await compare.exportButton.click()
  // The dialog has been cancelled and the page has heard, or "nothing" is only an export still
  // on its way: checked at once, this passed one time in ten with a message shown on a cancel,
  // and the export after it could be answered while this one was still going.
  await expect.poll(() => shell.saveDialogsAnswered()).toBe(1)
  await compare.canvasPainted()
  await expect(compare.exportStatus).toHaveText('')

  // The app still exports afterwards: the next one's dialog is answered, and it says so.
  await shell.answerSaveDialog('/no/such/folder/a.png')
  await compare.exportButton.click()

  await expect(compare.exportStatus).toContainText("Couldn't export: The file could not be saved there (ENOENT)")
})

test('opens images from the menu, adding slots for them', async ({ shell, compare }) => {
  await shell.answerOpenDialog(Object.values(trio).map((sample) => sample.path))

  await shell.chooseMenuItem('open')

  await expect
    .poll(async () => Object.values((await compare.state()).slots).map((slot) => slot?.name))
    .toEqual(Object.values(trio).map((sample) => sample.name))
})

test('undoes from the menu: the last shape, or the typing in a text field', async ({ shell, compare }) => {
  await compare.loadPair(pair)
  await compare.selectTool('Ellipse')
  await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
  await expect.poll(async () => (await compare.state()).undoSteps).toBe(1)

  await compare.labelField('Actual').pressSequentially('X')
  const typed = await compare.labelField('Actual').inputValue()
  await shell.chooseMenuItem('undo')
  await expect(compare.labelField('Actual')).not.toHaveValue(typed)
  expect((await compare.state()).annotations).toHaveLength(1)

  await compare.tool('Select').click()
  await shell.chooseMenuItem('undo')
  await expect.poll(async () => (await compare.state()).annotations).toEqual([])
  await shell.chooseMenuItem('redo')
  await expect.poll(async () => (await compare.state()).annotations.map((a) => a.kind)).toEqual(['ellipse'])
})

for (const how of ['close', 'quit'] as const) {
  test(`asks before a ${how} loses work that was not exported`, async ({ shell, compare }) => {
    await compare.loadPair(pair)
    await shell.answerCloseQuestion('cancel')

    await shell.leave(how)
    await expect.poll(() => shell.timesAskedToClose()).toBe(1)
    expect(await shell.windowCount()).toBe(1)
    expect((await compare.state()).layout).not.toBeNull()

    await shell.answerCloseQuestion('close')
    const ended = shell.ended()
    await shell.leave(how)
    await ended
  })

  test(`does not ask on a ${how} once the work is exported`, async ({ shell, compare }, testInfo) => {
    await compare.loadPair(pair)
    await shell.answerSaveDialog(testInfo.outputPath('a.png'))
    await compare.exportButton.click()
    await expect(compare.exportStatus).toContainText('Saved a.png')
    // Were it asked, this answer would keep the app open.
    await shell.answerCloseQuestion('cancel')

    const ended = shell.ended()
    await shell.leave(how)
    await ended
  })
}

test('brings a minimized window back to ask about closing', async ({ shell, compare }) => {
  await compare.loadPair(pair)
  await shell.answerCloseQuestion('cancel')
  await shell.minimize()

  await shell.leave('quit')

  await expect.poll(() => shell.timesAskedToClose()).toBe(1)
  await expect.poll(() => shell.minimized()).toBe(false)
})

for (const before of ['never exported', 'already exported once'] as const) {
  test(`finishes writing an export before it quits, and then has nothing to ask: ${before}`, async ({
    shell,
    compare,
  }, testInfo) => {
    await compare.loadPair(pair)
    const { layout } = await compare.state()
    if (before === 'already exported once') {
      await shell.answerSaveDialog(testInfo.outputPath('first.png'))
      await compare.exportButton.click()
      await expect(compare.exportStatus).toContainText('Saved first.png')
    }
    // Writing to a pipe waits until someone reads it: a save as slow as the test likes.
    const pipe = testInfo.outputPath('slow.png')
    execFileSync('mkfifo', [pipe])
    let png: Buffer
    try {
      await shell.answerCloseQuestion('cancel')
      await shell.openSaveDialog(() => compare.exportButton.click(), pipe)

      const ended = shell.ended()
      await shell.leave('quit')
      await expect.poll(() => shell.stayedOpen()).toBe(true)
      png = await readFile(pipe)
      await ended
    } finally {
      // CI uploads the output folder, and the upload warns about a pipe it finds there.
      await rm(pipe, { force: true })
    }

    expect(pngSize(png)).toEqual(layout?.canvas)
    // The last bytes of every PNG: the file is whole.
    expect(png.subarray(-8, -4).toString('latin1')).toBe('IEND')
  })
}

test('copies the comparison and pastes it back as an image', { tag: '@clipboard' }, async ({ shell, compare }) => {
  await compare.loadPair(pair)
  const { layout } = await compare.state()
  await shell.chooseMenuItem('copy')
  await expect(compare.exportStatus).toContainText('Copied the image')

  await compare.clearSlot('Actual')
  await shell.paste()

  await expect.poll(async () => (await compare.state()).slots.B).toMatchObject({ ...layout!.canvas })
})

test('fills the report with the Mac’s own version, and undoes typing in it from the menu', async ({ shell, report }) => {
  await report.reportTab.click()
  await report.startBlankButton.click()
  // The real version, from the preload: the user agent's is frozen at 10.15.7.
  const version = execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim().replace(/(?:\.0)+$/, '')
  await expect(report.field('OS')).toHaveValue(`macOS ${version}`)
  await expect(report.field('Browser')).toHaveValue('')
  await report.write('OS', 'macOS 10.15')
  await report.useThisMachineButton.click()
  await expect(report.field('OS')).toHaveValue(`macOS ${version}`)

  await report.field('Title').pressSequentially('Save moves')
  await shell.chooseMenuItem('undo')

  await expect(report.field('Title')).not.toHaveValue('Save moves')
})

test('names the menu’s Export for the tab showing, and exports the report from it', async ({ shell, compare, report }, testInfo) => {
  const folder = testInfo.outputPath('ticket-43')
  await compare.loadPair(pair)
  await expect.poll(() => shell.menuItemLabel('export')).toBe(EXPORT_LABELS.compare)
  await expect.poll(() => shell.menuItemEnabled('copy')).toBe(true)

  await report.reportTab.click()
  // Named for Report at once, and off until there's a report: the comparison isn't Report's to export.
  await expect.poll(() => shell.menuItemLabel('export')).toBe(EXPORT_LABELS.report)
  await expect.poll(() => shell.menuItemEnabled('export')).toBe(false)
  await expect.poll(() => shell.menuItemEnabled('copy')).toBe(false)
  await report.startBlankButton.click()
  await report.write('Title', 'Save fails for qa@example.test')
  await expect.poll(() => shell.menuItemEnabled('export')).toBe(true)
  expect(await shell.menuItemEnabled('copy')).toBe(false)
  await shell.answerSaveDialog(folder)

  await shell.chooseMenuItem('export')

  await expect(report.notice).toHaveText('Exported ticket-43')
  expect(await readdir(folder)).toEqual(['report.md'])
  expect(await readFile(`${folder}/report.md`, 'utf8')).toMatch(/^# Save fails for \[REDACTED:email-1\]\n/)
  await report.compareTab.click()
  await expect.poll(() => shell.menuItemLabel('export')).toBe(EXPORT_LABELS.compare)
  await expect.poll(() => shell.menuItemEnabled('copy')).toBe(true)
})

test('asks before a close loses a report that was not copied', async ({ shell, report }) => {
  await report.reportTab.click()
  await report.startBlankButton.click()
  await report.write('Title', 'Save button moves')
  await shell.answerCloseQuestion('cancel')

  await shell.leave('close')

  await expect.poll(() => shell.timesAskedToClose()).toBe(1)
  expect(await shell.windowCount()).toBe(1)
})

test('exports a report to a folder where the Save dialog says', async ({ shell, compare, report }, testInfo) => {
  const folder = testInfo.outputPath('ticket-42')
  await compare.loadPair(pair)
  await report.startReportButton.click()
  await report.write('Title', 'Save fails for qa@example.test')
  await report.addPastedLog('TypeError for qa@example.test')
  await shell.answerSaveDialog(folder)

  await report.exportButton.click()

  await expect(report.notice).toHaveText('Exported ticket-42')
  const names = await readdir(folder)
  const [comparison] = names.filter((name) => name.startsWith('comparison-'))
  expect(comparison).toMatch(/^comparison-\d{4}-\d{2}-\d{2}-\d{4}\.png$/)
  expect(names.filter((name) => name !== comparison).sort()).toEqual(
    [pair.actual.name, pair.expected.name, 'pasted-log-1.txt', 'report.md'].sort(),
  )
  expect(await readFile(`${folder}/report.md`, 'utf8')).toMatch(/^# Save fails for \[REDACTED:email-1\]\n/)
  expect(await readFile(`${folder}/pasted-log-1.txt`, 'utf8')).toBe('TypeError for [REDACTED:email-1]')
  expect((await readFile(`${folder}/${pair.expected.name}`)).subarray(0, 8)).toEqual(PNG_SIGNATURE)
})
