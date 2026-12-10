import { pair } from './data/samples'
import { expect, test } from './fixtures'
import type { ComparePage } from './pages/ComparePage'
import { shapes } from './support/annotations'

test.describe('the shortcuts panel', () => {
  test('takes the focus, keeps the canvas shortcuts out, and gives both back', async ({ compare }) => {
    await compare.loadPair(pair)
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
    await expect.poll(async () => shapes(await compare.state(), 'rect')).toHaveLength(1)
    // Drawing took the focus off the tool's button.
    await compare.tool('Rectangle').focus()
    await compare.press('?')
    await expect(compare.shortcutsPanel).toBeFocused()

    await compare.press('Delete')
    await compare.undo()
    expect((await compare.state()).annotations).toHaveLength(1)

    await compare.press('Escape')
    await expect(compare.shortcutsPanel).toBeHidden()
    await expect(compare.tool('Rectangle')).toBeFocused()
    // That Escape closed the panel and nothing else: the shape is still selected.
    expect((await compare.state()).selectedId).not.toBeNull()
    await compare.press('Delete')
    await expect.poll(async () => (await compare.state()).annotations).toEqual([])
  })

  for (const [how, open] of Object.entries({
    'the ? key': (compare: ComparePage) => compare.press('?'),
    'its button': (compare: ComparePage) => compare.shortcutsButton.click(),
  })) {
    test(`leaves the slot that was pressed as the paste target, opened with ${how}`, async ({ compare }) => {
      await compare.chooseFile('Expected', pair.expected.path)
      await expect(compare.slotPreview('Expected')).toBeVisible()
      await compare.pressSlot('Expected')
      await compare.copyToClipboard(pair.actual)

      await open(compare)
      await expect(compare.shortcutsPanel).toBeFocused()
      await compare.press('Escape')
      await expect(compare.shortcutsPanel).toBeHidden()
      await compare.paste()

      await expect.poll(async () => (await compare.state()).slots.A?.name).not.toBe(pair.expected.name)
      expect((await compare.state()).slots.B).toBeNull()
    })
  }
})
