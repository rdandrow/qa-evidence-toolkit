import { mixed, pair } from './data/samples'
import { expect, test } from './fixtures'
import { positionOnActual } from './support/annotations'

test.describe('image labels', () => {
  test('draws each label in a band above its image', async ({ compare }) => {
    await compare.loadPair(mixed)

    const { labels, layout } = await compare.state()
    expect(labels).toEqual({ A: 'Expected', B: 'Actual' })
    const band = layout!.labels!
    // Each label area sits directly above its image's cell, and the images start below it.
    expect(band.a).toMatchObject({ x: 0, y: 0 })
    expect(band.b.x).toBeGreaterThanOrEqual(band.a.x + band.a.width)
    expect(layout!.a.y).toBeGreaterThanOrEqual(band.a.height)
    expect(layout!.b.y).toBeGreaterThanOrEqual(band.b.height)
    expect(layout!.canvas.height).toBe(band.a.height + Math.max(layout!.a.height, layout!.b.height))
    // Readable on screen, not a sliver.
    expect(band.fontSize * (await compare.state()).scale).toBeGreaterThanOrEqual(8)
  })

  test('shows an edited label on the canvas, and leaves the other one alone', async ({ compare }) => {
    await compare.loadPair(pair)
    const expectedBefore = await compare.labelPixels('Expected')
    const actualBefore = await compare.labelPixels('Actual')

    await compare.renameSlot('Actual', 'Build 1.3')

    await expect.poll(async () => (await compare.state()).labels).toEqual({ A: 'Expected', B: 'Build 1.3' })
    await expect.poll(async () => (await compare.labelPixels('Actual')).equals(actualBefore)).toBe(false)
    expect((await compare.labelPixels('Expected')).equals(expectedBefore)).toBe(true)
    // The slot is now known by its new name.
    await expect(compare.slotByName('Build 1.3')).toHaveCount(1)
  })

  test('draws nothing for a blank label, but keeps the band while the other has text', async ({ compare }) => {
    await compare.loadPair(pair)
    const layoutBefore = (await compare.state()).layout
    const actualBefore = await compare.labelPixels('Actual')
    const expectedWithText = await compare.labelPixels('Expected')

    await compare.renameSlot('Expected', '')

    await expect.poll(async () => (await compare.state()).labels.A).toBe('')
    // The text is gone from the canvas...
    await expect.poll(async () => (await compare.labelPixels('Expected')).equals(expectedWithText)).toBe(false)
    // ...and nothing else moved, apart from the layout recording that the label is now blank.
    expect((await compare.state()).layout).toEqual({
      ...layoutBefore,
      labels: { ...layoutBefore!.labels, a: { ...layoutBefore!.labels!.a, text: '' } },
    })
    expect((await compare.labelPixels('Actual')).equals(actualBefore)).toBe(true)
    // A label of only spaces is blank too: the same pixels.
    const blank = await compare.labelPixels('Expected')
    await compare.renameSlot('Expected', ' ')
    await expect.poll(async () => (await compare.state()).labels.A).toBe(' ')
    expect((await compare.labelPixels('Expected')).equals(blank)).toBe(true)
  })

  test('removes the band when every label is cleared, and annotations stay on their image', async ({ compare }) => {
    await compare.loadPair(mixed)
    await compare.selectTool('Rectangle')
    const { layout } = await compare.state()
    const onActual = { x: layout!.b.x + layout!.b.width * 0.3, y: layout!.b.y + layout!.b.height * 0.3 }
    await compare.drag(onActual, { x: onActual.x + layout!.b.width * 0.2, y: onActual.y + layout!.b.height * 0.2 })
    await expect.poll(async () => (await compare.state()).undoSteps).toBe(1)
    const before = await compare.state()

    await compare.renameSlot('Expected', '')
    await compare.renameSlot('Actual', '')

    await expect.poll(async () => (await compare.state()).layout?.labels).toBeNull()
    await compare.canvasSettled()
    const after = await compare.state()
    expect(after.layout!.canvas.height).toBe(before.layout!.canvas.height - before.layout!.labels!.a.height)
    expect(after.layout!.b.y).toBe(before.layout!.b.y - before.layout!.labels!.a.height)
    expect(positionOnActual(after)).toEqual({
      x: expect.closeTo(positionOnActual(before).x, 3),
      y: expect.closeTo(positionOnActual(before).y, 3),
    })
    // Moving with the layout isn't an undo step.
    expect(after.undoSteps).toBe(1)
  })

  test('keeps canvas shortcuts out of the label field', async ({ compare }) => {
    await compare.loadPair(pair)
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 160 }, { x: 300, y: 300 })
    await expect.poll(async () => (await compare.state()).selectedId).not.toBeNull()

    await compare.pressAtEndOfLabel('Expected', 'Backspace')

    // Backspace edited the label, and did not delete the selected shape.
    await expect.poll(async () => (await compare.state()).labels.A).toBe('Expecte')
    expect((await compare.state()).annotations).toHaveLength(1)
  })
})
