import { pair } from './data/samples'
import { expect, test } from './fixtures'
import { NO_SLOT_FOR_DROP, NO_SLOT_FOR_PASTE } from '../src/lib/useStrayIntake'
import type { TestState } from '../src/store/testState'

const slotNames = (state: TestState) => ({
  A: state.slots.A?.name ?? null,
  B: state.slots.B?.name ?? null,
})

test.describe('getting screenshots in', () => {
  test('pastes from the clipboard into Expected, then Actual', async ({ compare }) => {
    await compare.copyToClipboard(pair.expected)

    await compare.paste()
    await expect(compare.slotPreview('Expected')).toBeVisible()
    await compare.paste()

    await expect(compare.slotPreview('Actual')).toBeVisible()
    await compare.canvasSettled()
    const size = { width: pair.expected.width, height: pair.expected.height }
    await expect.poll(async () => (await compare.state()).slots).toMatchObject({ A: size, B: size })
    await expect(compare.canvas).toBeVisible()
  })

  test('pastes a screenshot while a label field still has the focus from a rename', async ({ compare }) => {
    await compare.renameSlot('Expected', 'Figma')
    await expect(compare.labelField('Expected')).toBeFocused()
    await compare.copyToClipboard(pair.expected)

    await compare.paste()

    await expect(compare.slotPreview('Expected')).toBeVisible()
    await expect.poll(async () => (await compare.state()).slots.A?.width).toBe(pair.expected.width)
    // The label is untouched: the screenshot went to the slot, not into the text field.
    expect((await compare.state()).labels.A).toBe('Figma')
  })

  test('replaces the screenshot in a slot that was pressed, and only that one', async ({ compare }) => {
    await compare.loadPair(pair)
    await compare.copyToClipboard(pair.actual)

    await compare.paste()
    // Both slots are full and neither was pressed, so the paste goes nowhere. A slot that
    // took it would be marked as loading in the same tick as the paste, before its image
    // arrives, so this read can't be too early.
    const untouched = await compare.state()
    expect(untouched.loadingSlots).toEqual([])
    expect(slotNames(untouched)).toEqual({ A: pair.expected.name, B: pair.actual.name })

    await compare.pressSlot('Expected')
    await expect(compare.slot('Expected')).toHaveAttribute('data-active', 'true')
    await compare.paste()

    await expect.poll(async () => slotNames(await compare.state()).A).not.toBe(pair.expected.name)
    expect(slotNames(await compare.state()).B).toBe(pair.actual.name)
    await expect(compare.slot('Expected')).not.toHaveAttribute('data-active')
  })

  test('ends a pressed slot’s turn on Escape', async ({ compare }) => {
    await compare.loadPair(pair)
    await compare.pressSlot('Actual')
    await expect(compare.slot('Actual')).toHaveAttribute('data-active', 'true')

    await compare.press('Escape')

    await expect(compare.slot('Actual')).not.toHaveAttribute('data-active')
  })

  test('keeps the screenshot and says why when a dropped file is not an image', async ({ compare }) => {
    await compare.loadPair(pair)

    await compare.dropFile('Actual', { name: 'notes.txt', mimeType: 'text/plain', text: 'hello' })

    await expect(compare.slotError('Actual')).toHaveText('That file is not an image.')
    await expect(compare.slotPreview('Actual')).toBeVisible()
    await expect.poll(async () => (await compare.state()).slots.B?.name).toBe(pair.actual.name)
  })

  test('says so when a file has no size, and keeps the slot empty', async ({ compare }) => {
    await compare.chooseFile('Expected', {
      name: 'zero.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"/>'),
    })

    await expect(compare.slotError('Expected')).toHaveText('Could not load that file as an image.')
    await expect.poll(async () => (await compare.state()).slots.A).toBeNull()
  })

  test('keeps the work when a file is dropped beside the slots, and says where it goes', async ({ compare }) => {
    await compare.loadPair(pair)

    await compare.dropOnPage(pair.actual)

    await expect(compare.exportStatus).toHaveText(NO_SLOT_FOR_DROP)
    const state = await compare.state()
    expect(state.loadingSlots).toEqual([])
    expect(slotNames(state)).toEqual({ A: pair.expected.name, B: pair.actual.name })
  })

  test('says what to do when a paste has no slot to go to', async ({ compare }) => {
    await compare.loadPair(pair)
    await compare.copyToClipboard(pair.actual)

    await compare.paste()
    await expect(compare.exportStatus).toHaveText(NO_SLOT_FOR_PASTE)
    await compare.pressSlot('Actual')
    await compare.paste()

    await expect(compare.exportStatus).toBeEmpty()
  })
})
