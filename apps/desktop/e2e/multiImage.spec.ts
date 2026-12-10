import { validateFinding } from '@qa-evidence-toolkit/core'
import { mixed, pair, trio } from './data/samples'
import { expect, test } from './fixtures'
import type { ComparePage } from './pages/ComparePage'
import { positionOnImage } from './support/annotations'
import { pixelDifference, pngSize } from './support/pixels'

const MODES = ['Match height', 'Match width', 'Fit (letterbox)', 'Stretch']

async function loadTrio(compare: ComparePage) {
  await compare.addImageButton.click()
  await compare.chooseFile('Expected', trio.figma.path)
  await compare.chooseFile('Actual', trio.ios.path)
  await compare.chooseFile('Image 3', trio.web.path)
  await expect.poll(async () => (await compare.state()).layout?.images.filter(Boolean)).toHaveLength(3)
  await compare.canvasSettled()
}

/** Draws a rectangle a quarter of the way into the nth image, a fifth of its size. */
async function drawOnImage(compare: ComparePage, index: number) {
  const image = (await compare.state()).layout!.images[index]!
  const from = { x: image.x + image.width * 0.25, y: image.y + image.height * 0.25 }
  await compare.selectTool('Rectangle')
  await compare.drag(from, { x: from.x + image.width * 0.2, y: from.y + image.height * 0.2 })
}

test.describe('more or fewer than two images', () => {
  test('shows the canvas from the first image, and keeps its markup when the other one arrives', async ({ compare }) => {
    await compare.chooseFile('Actual', mixed.actual.path)
    await compare.canvasSettled()
    const alone = (await compare.state()).layout!
    expect(alone.images[0]).toBeNull()
    expect(alone.cells[0]).toMatchObject({ width: alone.cells[1].width, height: alone.cells[1].height })
    await drawOnImage(compare, 1)
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const before = positionOnImage(await compare.state(), 1)

    await compare.chooseFile('Expected', mixed.expected.path)

    await expect.poll(async () => (await compare.state()).layout?.images[0]).not.toBeNull()
    const after = await compare.state()
    expect(after.layout!.images[1]).not.toEqual(alone.images[1])
    expect(positionOnImage(after, 1).x).toBeCloseTo(before.x, 2)
    expect(positionOnImage(after, 1).y).toBeCloseTo(before.y, 2)
  })

  test('takes a file dropped on an empty panel, and ignores one dropped on an image', async ({ compare }) => {
    await compare.chooseFile('Expected', mixed.expected.path)
    await compare.canvasSettled()
    const { cells } = (await compare.state()).layout!
    const centre = (cell: (typeof cells)[number]) => ({ x: cell.x + cell.width / 2, y: cell.y + cell.height / 2 })

    await compare.dropOnCanvas(mixed.actual, centre(cells[0]))
    // A slot that took it would be loading at once.
    expect((await compare.state()).loadingSlots).toEqual([])
    await compare.dropOnCanvas(mixed.actual, centre(cells[1]))

    await expect.poll(async () => (await compare.state()).slots.B?.name).toBe(mixed.actual.name)
    expect((await compare.state()).slots.A?.name).toBe(mixed.expected.name)
  })

  test('keeps what is drawn on an empty panel when its image arrives, and drops it with the slot', async ({ compare }) => {
    await compare.chooseFile('Expected', pair.expected.path)
    await compare.addImageButton.click()
    await compare.canvasSettled()
    const { cells } = (await compare.state()).layout!
    await compare.selectTool('Marker')
    for (const cell of [cells[1], cells[2]]) {
      await compare.clickCanvas({ x: cell.x + cell.width / 2, y: cell.y + cell.height / 2 })
    }
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(2)
    const [onActual] = (await compare.state()).annotations

    await compare.chooseFile('Actual', pair.actual.path)
    await expect.poll(async () => (await compare.state()).slots.B).not.toBeNull()
    expect((await compare.state()).annotations).toHaveLength(2)
    await compare.removeSlot('Image 3')

    await expect.poll(async () => (await compare.state()).annotations).toEqual([onActual])
  })

  test('compares, annotates and exports three images of mixed sizes in every mode', async ({ compare }) => {
    await loadTrio(compare)
    await drawOnImage(compare, 2)
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const drawn = positionOnImage(await compare.state(), 2)

    for (const mode of MODES) {
      await test.step(mode, async () => {
        await compare.chooseMode(mode)
        await compare.canvasSettled()
        const state = await compare.state()
        expect(positionOnImage(state, 2).x).toBeCloseTo(drawn.x, 2)
        expect(positionOnImage(state, 2).y).toBeCloseTo(drawn.y, 2)

        const { png } = await compare.exportPng()

        expect(pngSize(png)).toEqual(state.layout!.canvas)
        const finding = await compare.findingStub()
        expect(validateFinding(finding).ok).toBe(true)
        expect(finding?.attachments.map((a) => a.kind)).toEqual([
          'screenshot',
          'screenshot',
          'screenshot',
          'annotated-image',
        ])
      })
    }
  })

  test('exports all four images', async ({ compare }) => {
    await loadTrio(compare)
    await compare.addImageButton.click()
    await compare.chooseFile('Image 4', pair.actual.path)
    await expect.poll(async () => (await compare.state()).layout?.images.filter(Boolean)).toHaveLength(4)
    await compare.canvasSettled()
    await expect(compare.slotPreview('Image 4')).toBeVisible()

    const { png } = await compare.exportPng()

    const { layout } = await compare.state()
    expect(pngSize(png)).toEqual(layout!.canvas)
    // The fourth image is in it, not only its space: the sample's dark header bar.
    const fourth = layout!.images[3]!
    const exported = await compare.pixels(png)
    const at = ((fourth.y + 2) * exported.width + fourth.x + Math.round(fourth.width / 2)) * 4
    expect([...exported.data.subarray(at, at + 3)]).not.toEqual([255, 255, 255])
  })

  test('keeps markup on its image when another slot is added or removed, and drops it with its own', async ({ compare }) => {
    await loadTrio(compare)
    await drawOnImage(compare, 1)
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const drawn = positionOnImage(await compare.state(), 1)
    await drawOnImage(compare, 2)
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(2)

    await compare.addImageButton.click()
    await expect(compare.slot('Image 4')).toBeVisible()
    await expect(compare.addImageButton).toBeHidden()
    expect((await compare.state()).annotations).toHaveLength(2)

    await compare.removeSlot('Image 3')

    await expect.poll(async () => Object.keys((await compare.state()).slots)).toEqual(['A', 'B', 'D'])
    const after = await compare.state()
    expect(after.annotations).toHaveLength(1)
    expect(positionOnImage(after, 1).x).toBeCloseTo(drawn.x, 2)
    expect(positionOnImage(after, 1).y).toBeCloseTo(drawn.y, 2)
  })

  test('leaves the empty panel out of an export, as if its slot were not there', async ({ compare }) => {
    await compare.loadPair(pair)
    await drawOnImage(compare, 0)
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const together = await compare.exportPng()

    // The same two images, now with an empty slot between them.
    await compare.addImageButton.click()
    await compare.chooseFile('Image 3', pair.actual.path)
    await compare.renameSlot('Image 3', 'Actual')
    await compare.clearSlot('Actual')
    await compare.renameSlot('Actual', 'Nothing here')
    await expect
      .poll(async () => (await compare.state()).layout?.images.map((image) => image !== null))
      .toEqual([true, false, true])
    await compare.canvasSettled()
    const { layout } = await compare.state()
    const apart = await compare.exportPng()

    expect(pngSize(apart.png)).toEqual(pngSize(together.png))
    expect(layout!.canvas.width).toBeGreaterThan(pngSize(apart.png).width)
    const difference = pixelDifference(await compare.pixels(apart.png), await compare.pixels(together.png))
    expect(difference).toEqual({ different: 0, largest: 0 })
  })

  test('says when text that runs onto an empty panel is cut from the export', async ({ compare }) => {
    await compare.chooseFile('Expected', pair.expected.path)
    await compare.canvasSettled()
    const image = (await compare.state()).layout!.images[0]!
    await compare.selectTool('Text')
    await compare.clickCanvas({ x: image.x + image.width - 60, y: image.y + 100 })
    await compare.typeText('This runs over the edge')
    await compare.finishText()
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)

    await compare.exportPng()

    await expect(compare.exportStatus).toContainText('Markup on an empty panel was left out.')
  })

  test('four slots, some empty, have no detectable accessibility problems', { tag: '@a11y' }, async ({ compare, scanA11y }) => {
    await compare.chooseFile('Expected', pair.expected.path)
    await compare.addImageButton.click()
    await compare.addImageButton.click()
    await expect(compare.slotByName('Image 4')).toBeVisible()
    await compare.canvasSettled()

    expect(await scanA11y()).toEqual([])
  })
})
