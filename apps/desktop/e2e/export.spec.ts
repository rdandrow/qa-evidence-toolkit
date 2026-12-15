import { validateFinding } from '@qa-evidence-toolkit/core'
import { CANVAS_FONT_FAMILY, CANVAS_FONT_WEIGHTS } from '../src/lib/canvasFont'
import { DEFAULT_LABELS } from '../src/store/slotLabels'
import { mixed, pair, retina } from './data/samples'
import { expect, test } from './fixtures'
import { pixelDifference, pngSize } from './support/pixels'

test.describe('export and copy', () => {
  test("exports a PNG at the canvas's native size, named by the date, even when shown scaled down", async ({
    compare,
  }) => {
    await compare.loadPair(retina)
    const { layout, scale } = await compare.state()
    expect(scale).toBeLessThan(1)

    const { name, png } = await compare.exportPng()

    // Exactly the layout's canvas: scaling the displayed Stage back up would lose a pixel.
    expect(pngSize(png)).toEqual(layout!.canvas)
    expect(name).toMatch(/^comparison-\d{4}-\d{2}-\d{2}-\d{4}\.png$/)
    await expect(compare.exportStatus).toHaveText(`Saved ${name}`)
  })

  test.describe('with the canvas shown at full size', () => {
    // Wide enough for the sample pair at scale 1, so a screenshot of the canvas has the
    // export's pixels and the two can be compared directly.
    test.use({ viewport: { width: 1920, height: 1200 } })

    test('the export matches the screen, with labels and annotations, and no handles', async ({ compare }) => {
      await compare.loadPair(pair)
      expect((await compare.state()).scale).toBe(1)
      await compare.renameSlot('Actual', 'Build 1.3')
      await compare.selectTool('Rectangle')
      await compare.drag({ x: 1000, y: 150 }, { x: 1300, y: 330 })
      await compare.selectTool('Marker')
      await compare.clickCanvas({ x: 1340, y: 140 })
      await compare.selectTool('Text')
      await compare.clickCanvas({ x: 1000, y: 380 })
      await compare.typeText('Moved and recolored')

      // From the open text editor, the marker still selected: the edit is committed first,
      // and the handles stay out of the image.
      const { png } = await compare.exportWithShortcut()

      await expect.poll(async () => (await compare.state()).textDraft).toBeNull()
      const { annotations, layout } = await compare.state()
      expect(annotations.map((a) => a.kind)).toEqual(['rect', 'marker', 'text'])
      expect(pngSize(png)).toEqual(layout!.canvas)
      // Deselect, so the screen shows what the export should: no handles.
      await compare.press('Escape')
      await expect.poll(async () => (await compare.state()).selectedId).toBeNull()
      const screen = await compare.pixels(await compare.canvasScreenshot())
      const exported = await compare.pixels(png)
      // The same drawing code at the same scale: no tolerance needed. If a browser or GPU
      // ever differs by a shade, measure it and allow that, and say why here.
      expect(pixelDifference(exported, screen)).toEqual({ different: 0, largest: 0 })
      // The gap between the images is white in the image too (owner's choice), not the
      // page's grey: the middle of the gap, halfway down.
      const gap = (Math.floor(layout!.canvas.height / 2) * exported.width + layout!.images[0]!.width + 2) * 4
      expect([...exported.data.subarray(gap, gap + 4)]).toEqual([255, 255, 255, 255])
    })

    test('leaves a shape still being drawn out of the export', async ({ compare }) => {
      await compare.loadPair(pair)
      const before = await compare.pixels(await compare.canvasScreenshot())
      await compare.selectTool('Rectangle')
      await compare.startDrag({ x: 200, y: 150 }, { x: 500, y: 330 })

      const { png } = await compare.exportWithShortcut()

      await compare.releaseMouse()
      expect(pixelDifference(await compare.pixels(png), before)).toEqual({ different: 0, largest: 0 })
    })
  })

  test('exports the same image in the dark theme as in the light one', async ({ compare, page }) => {
    // Opened again in each theme: a color read while the canvas is drawn wouldn't change
    // under a canvas that's already there.
    const exportIn = async (colorScheme: 'light' | 'dark') => {
      await page.emulateMedia({ colorScheme })
      await compare.open()
      await compare.loadPair(pair)
      return (await compare.exportPng()).png
    }

    const light = await exportIn('light')
    const dark = await exportIn('dark')

    expect(dark.equals(light)).toBe(true)
  })

  test('loads the bundled canvas font in every weight and every subset', async ({ compare }) => {
    await compare.loadPair(pair)

    const faces = await compare.fontFaces(CANVAS_FONT_FAMILY)
    expect(new Set(faces.map((face) => face.weight))).toEqual(new Set(CANVAS_FONT_WEIGHTS.map(String)))
    // Not only the Latin subset the sample labels use: Cyrillic, Greek and the rest too.
    expect(faces.length).toBeGreaterThan(CANVAS_FONT_WEIGHTS.length)
    expect(faces.filter((face) => face.status !== 'loaded')).toEqual([])
  })

  test('copies the image, and the copy pastes back in as an image', async ({ compare }) => {
    await compare.loadPair(pair)
    const { canvas } = (await compare.state()).layout!

    await compare.copyImage()

    await expect(compare.exportStatus).toHaveText('Copied the image')
    await expect(compare.copiedButton).toBeVisible()
    expect(pngSize(await compare.clipboardPng())).toEqual(canvas)
    // Pasted into an empty slot, the copy loads as a screenshot of the canvas's size.
    await compare.clearSlot('Actual')
    await compare.paste()
    await expect
      .poll(async () => (await compare.state()).slots.B)
      .toEqual({ name: expect.any(String), width: canvas.width, height: canvas.height })
  })

  test('the finding stub validates against the core model in every normalization mode', async ({ compare }) => {
    await compare.loadPair(mixed)
    const modes = ['Match height', 'Match width', 'Fit (letterbox)', 'Stretch']
    const results = []

    for (const mode of modes) {
      await compare.chooseMode(mode)
      await compare.canvasSettled()
      const { layout } = await compare.state()
      const finding = await compare.findingStub()
      results.push({
        mode,
        valid: validateFinding(finding).ok,
        title: finding?.title,
        annotated: finding?.attachments.find((a) => a.kind === 'annotated-image'),
        canvas: layout!.canvas,
      })
    }

    for (const result of results) {
      expect(result, result.mode).toMatchObject({
        valid: true,
        title: `${DEFAULT_LABELS.A} vs ${DEFAULT_LABELS.B}`,
        annotated: { ...result.canvas, dataUrl: expect.stringMatching(/^data:image\/png;base64,/) },
      })
    }
    // A phone beside a desktop capture: the modes give different canvases (fit and stretch
    // share one cell size, so they share a canvas).
    expect(new Set(results.map((r) => `${r.canvas.width}x${r.canvas.height}`)).size).toBe(3)
  })
})
