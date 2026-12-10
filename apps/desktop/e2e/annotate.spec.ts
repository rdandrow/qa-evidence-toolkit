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

    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const state = await compare.state()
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
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const before = (await compare.state()).annotations[0]

    await compare.drag({ x: 200, y: 190 }, { x: 500, y: 290 })

    await expect.poll(async () => (await compare.state()).annotations[0].x).not.toBe(before.x)
    const state = await compare.state()
    const [after] = state.annotations
    expect(Math.abs(after.x - before.x - 300)).toBeLessThanOrEqual(screenPixels(state, 2))
    expect(Math.abs(after.y - before.y - 100)).toBeLessThanOrEqual(screenPixels(state, 2))
  })

  test('resizes the selected shape from a corner handle', async ({ compare }) => {
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const [before] = shapes(await compare.state(), 'rect')

    await compare.drag(
      { x: before.x + before.width, y: before.y + before.height },
      { x: before.x + before.width + 150, y: before.y + before.height + 90 },
    )

    await expect.poll(async () => shapes(await compare.state(), 'rect')[0].width).not.toBe(before.width)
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

    await compare.typeText('Button moved')
    await compare.finishText()

    await expect(compare.textEditor).toHaveCount(0)
    await expect.poll(async () => shapes(await compare.state(), 'text').map((a) => a.text)).toEqual(['Button moved'])
    const [text] = shapes(await compare.state(), 'text')

    await compare.doubleClickCanvas({ x: text.x + text.fontSize, y: text.y + text.fontSize / 2 })
    await expect(compare.textEditor).toHaveValue('Button moved')
    await compare.typeText(' right')
    await compare.finishText()

    await expect
      .poll(async () => shapes(await compare.state(), 'text').map((a) => a.text))
      .toEqual(['Button moved right'])
  })

  test('types text inside a shape by clicking in it', async ({ compare }) => {
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 500, y: 360 })
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const drawn = (await compare.state()).annotations[0]
    await compare.selectTool('Text')

    await compare.clickCanvas({ x: 200, y: 200 })
    await expect(compare.textEditor).toBeFocused()
    await compare.typeText('Wrong total')
    await compare.finishText()

    await expect.poll(async () => shapes(await compare.state(), 'text').map((a) => a.text)).toEqual(['Wrong total'])
    const state = await compare.state()
    const [text] = shapes(state, 'text')
    expect(Math.abs(text.x - 200)).toBeLessThanOrEqual(screenPixels(state))
    expect(Math.abs(text.y - 200)).toBeLessThanOrEqual(screenPixels(state))
    expect(state.annotations[0]).toEqual(drawn)
  })

  test('edits text that a box was drawn around, instead of adding more over it', async ({ compare }) => {
    await compare.selectTool('Text')
    await compare.clickCanvas({ x: 200, y: 200 })
    await compare.typeText('Wrong total')
    await compare.finishText()
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 500, y: 360 })
    await expect.poll(async () => (await compare.state()).annotations.map((a) => a.kind)).toEqual(['text', 'rect'])
    const [text] = shapes(await compare.state(), 'text')
    await compare.selectTool('Text')

    await compare.doubleClickCanvas({ x: text.x + text.fontSize, y: text.y + text.fontSize / 2 })

    await expect(compare.textEditor).toHaveValue('Wrong total')
  })

  test('leaves text alone when a resize handle over it is double-clicked', async ({ compare }) => {
    await compare.selectTool('Text')
    await compare.clickCanvas({ x: 300, y: 200 })
    await compare.typeText('Wrong total')
    await compare.finishText()
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const [text] = shapes(await compare.state(), 'text')
    // A box whose corner, and so its handle, is on the text.
    const corner = { x: text.x + text.fontSize, y: text.y + text.fontSize / 2 }
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 60 }, corner)
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(2)
    const [box] = shapes(await compare.state(), 'rect')

    await compare.doubleClickCanvas({ x: box.x + box.width, y: box.y + box.height })

    await expect.poll(async () => (await compare.state()).selectedId).toBe(box.id)
    await expect(compare.textEditor).toHaveCount(0)
  })

  test('drags a shape with the text tool without starting text in it', async ({ compare }) => {
    await compare.selectTool('Ellipse')
    await compare.drag({ x: 100, y: 120 }, { x: 500, y: 360 })
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    const before = (await compare.state()).annotations[0]
    await compare.selectTool('Text')
    await compare.pointAt({ x: 300, y: 240 })
    await expect.poll(() => compare.canvasCursor()).toBe('text')

    await compare.startDrag({ x: 300, y: 240 }, { x: 600, y: 340 })
    await expect.poll(() => compare.canvasCursor()).toBe('move')
    await compare.releaseMouse()

    await expect.poll(async () => (await compare.state()).annotations[0].x).not.toBe(before.x)
    await expect(compare.textEditor).toHaveCount(0)
    await expect.poll(() => compare.canvasCursor()).toBe('text')
    const state = await compare.state()
    expect(state.annotations).toHaveLength(1)
    expect(state.selectedId).toBe(before.id)
  })

  test('undoes and redoes from the keyboard and the toolbar', async ({ compare }) => {
    await compare.selectTool('Ellipse')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
    await compare.selectTool('Arrow')
    await compare.drag({ x: 1000, y: 100 }, { x: 1200, y: 300 })
    await expect.poll(async () => (await compare.state()).annotations.map((a) => a.kind)).toEqual(['ellipse', 'arrow'])
    const drawn = (await compare.state()).annotations

    await compare.undo()
    await expect.poll(async () => (await compare.state()).annotations).toEqual([drawn[0]])
    await compare.undoButton.click()
    await expect.poll(async () => (await compare.state()).annotations).toEqual([])

    await compare.redo()
    await compare.redoButton.click()
    await expect.poll(async () => (await compare.state()).annotations).toEqual(drawn)
    await expect.poll(() => compare.state()).toMatchObject({ undoSteps: 2, redoSteps: 0 })
  })

  test('removes the selected shape with Delete', async ({ compare }) => {
    await compare.selectTool('Marker')
    await compare.clickCanvas({ x: 400, y: 300 })
    await expect.poll(async () => (await compare.state()).annotations.map((a) => a.kind)).toEqual(['marker'])

    await compare.press('Delete')

    await expect.poll(async () => (await compare.state()).annotations).toEqual([])
  })

  test('keeps the selected tool filled while it is pointed at', async ({ compare }) => {
    await compare.selectTool('Rectangle')
    // Moved away from, then back: its icon is white, so without the fill it can't be seen.
    await compare.tool('Text').hover()
    const filled = await compare.backgroundColor(compare.tool('Rectangle'))
    expect(filled).not.toBe(await compare.backgroundColor(compare.tool('Ellipse')))

    await compare.tool('Rectangle').hover()

    await expect(compare.tool('Rectangle')).toHaveCSS('background-color', filled)
  })
})

test.describe('annotations and the layout', () => {
  test('keeps a shape on its image when the normalization mode changes, without adding an undo step', async ({ compare }) => {
    // Images of different sizes, so each mode really places them differently.
    await compare.loadPair(mixed)
    await compare.selectTool('Rectangle')
    const { layout } = await compare.state()
    const onActual = { x: layout!.images[1]!.x + layout!.images[1]!.width * 0.25, y: layout!.images[1]!.y + layout!.images[1]!.height * 0.25 }
    await compare.drag(onActual, { x: onActual.x + layout!.images[1]!.width * 0.2, y: onActual.y + layout!.images[1]!.height * 0.2 })
    await expect.poll(async () => (await compare.state()).undoSteps).toBe(1)
    const before = await compare.state()

    await compare.chooseMode('Match width')

    await expect.poll(async () => (await compare.state()).mode).toBe('match-width')
    const after = await compare.state()
    expect(after.layout!.images[1]!).not.toEqual(before.layout!.images[1]!)
    expect(after.annotations.map((a) => a.id)).toEqual(before.annotations.map((a) => a.id))
    // Still the same fraction of the way into the Actual image, wherever that image now sits.
    expect(positionOnActual(after)).toEqual({
      x: expect.closeTo(positionOnActual(before).x, 3),
      y: expect.closeTo(positionOnActual(before).y, 3),
    })
    expect(after.undoSteps).toBe(1)
  })
})
