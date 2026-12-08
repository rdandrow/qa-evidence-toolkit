import { mixed, pair } from './data/samples'
import { expect, test } from './fixtures'
import { positionOnActual, screenPixels, shapes } from './support/annotations'

test.describe('annotating the comparison', () => {
  test.beforeEach(async ({ compare }) => {
    await compare.loadPair(pair)
  })

  test('draws a rectangle where the pointer dragged, and selects it', async ({ compare }) => {
    await compare.selectTool('Rectangle')

    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })

    const state = await compare.state()
    expect(state.annotations).toHaveLength(1)
    const [rect] = shapes(state, 'rect')
    // A canvas point lands within one screen pixel of the request.
    expect(Math.abs(rect.x - 100)).toBeLessThanOrEqual(screenPixels(state))
    expect(Math.abs(rect.y - 120)).toBeLessThanOrEqual(screenPixels(state))
    expect(Math.abs(rect.width - 200)).toBeLessThanOrEqual(screenPixels(state, 2))
    expect(Math.abs(rect.height - 140)).toBeLessThanOrEqual(screenPixels(state, 2))
    expect(state.selectedId).toBe(rect.id)
  })

  test('moves a shape by dragging it, with any tool', async ({ compare }) => {
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
    const before = (await compare.state()).annotations[0]

    await compare.drag({ x: 200, y: 190 }, { x: 500, y: 290 })

    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const state = await compare.state()
    const [after] = state.annotations
    expect(Math.abs(after.x - before.x - 300)).toBeLessThanOrEqual(screenPixels(state, 2))
    expect(Math.abs(after.y - before.y - 100)).toBeLessThanOrEqual(screenPixels(state, 2))
  })

  test('resizes the selected shape from a corner handle', async ({ compare }) => {
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
    const [before] = shapes(await compare.state(), 'rect')

    await compare.drag(
      { x: before.x + before.width, y: before.y + before.height },
      { x: before.x + before.width + 150, y: before.y + before.height + 90 },
    )

    const state = await compare.state()
    const [after] = shapes(state, 'rect')
    expect(state.annotations).toHaveLength(1)
    expect(Math.abs(after.width - before.width - 150)).toBeLessThanOrEqual(screenPixels(state, 3))
    expect(Math.abs(after.height - before.height - 90)).toBeLessThanOrEqual(screenPixels(state, 3))
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(screenPixels(state))
    expect(after.strokeWidth).toBe(before.strokeWidth)
  })

  test('types text in place, and edits it again on a double-click', async ({ compare }) => {
    await compare.selectTool('Text')
    await compare.clickCanvas({ x: 200, y: 200 })
    await expect(compare.textEditor).toBeFocused()

    await compare.type('Button moved')
    await compare.press('Enter')

    await expect(compare.textEditor).toHaveCount(0)
    const [text] = shapes(await compare.state(), 'text')
    expect(text.text).toBe('Button moved')

    await compare.doubleClickCanvas({ x: text.x + text.fontSize, y: text.y + text.fontSize / 2 })
    await expect(compare.textEditor).toHaveValue('Button moved')
    await compare.type(' right')
    await compare.press('Enter')

    await expect
      .poll(async () => shapes(await compare.state(), 'text').map((a) => a.text))
      .toEqual(['Button moved right'])
  })

  test('undoes and redoes from the keyboard and the toolbar', async ({ compare }) => {
    await compare.selectTool('Ellipse')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
    await compare.selectTool('Arrow')
    await compare.drag({ x: 1000, y: 100 }, { x: 1200, y: 300 })
    const drawn = (await compare.state()).annotations
    expect(drawn.map((a) => a.kind)).toEqual(['ellipse', 'arrow'])

    await compare.undo()
    await expect.poll(async () => (await compare.state()).annotations).toEqual([drawn[0]])
    await compare.undoButton.click()
    await expect.poll(async () => (await compare.state()).annotations).toEqual([])

    await compare.redo()
    await compare.redoButton.click()
    await expect.poll(async () => (await compare.state()).annotations).toEqual(drawn)
    expect(await compare.state()).toMatchObject({ undoSteps: 2, redoSteps: 0 })
  })

  test('removes the selected shape with Delete', async ({ compare }) => {
    await compare.selectTool('Marker')
    await compare.clickCanvas({ x: 400, y: 300 })
    await expect.poll(async () => (await compare.state()).annotations.map((a) => a.kind)).toEqual(['marker'])

    await compare.press('Delete')

    await expect.poll(async () => (await compare.state()).annotations).toEqual([])
  })
})

test.describe('annotations and the layout', () => {
  test('keeps a shape on its image when the normalization mode changes, without adding an undo step', async ({ compare }) => {
    // Images of different sizes, so each mode really places them differently.
    await compare.loadPair(mixed)
    await compare.selectTool('Rectangle')
    const { layout } = await compare.state()
    const onActual = { x: layout!.b.x + layout!.b.width * 0.25, y: layout!.b.y + layout!.b.height * 0.25 }
    await compare.drag(onActual, { x: onActual.x + layout!.b.width * 0.2, y: onActual.y + layout!.b.height * 0.2 })
    const before = await compare.state()
    expect(before.undoSteps).toBe(1)

    await compare.chooseMode('Match width')

    await expect.poll(async () => (await compare.state()).mode).toBe('match-width')
    const after = await compare.state()
    expect(after.layout!.b).not.toEqual(before.layout!.b)
    expect(after.annotations.map((a) => a.id)).toEqual(before.annotations.map((a) => a.id))
    // Still the same fraction of the way into the Actual image, wherever that image now sits.
    expect(positionOnActual(after)).toEqual({
      x: expect.closeTo(positionOnActual(before).x, 3),
      y: expect.closeTo(positionOnActual(before).y, 3),
    })
    expect(after.undoSteps).toBe(1)
  })
})
