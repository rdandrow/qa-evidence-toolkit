import { pair } from './data/samples'
import { expect, test } from './fixtures'

const slotNames = (state: { slots: Record<'A' | 'B', { name: string } | null> }) => ({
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
    const state = await compare.state()
    expect(state.slots.A).toMatchObject({ width: pair.expected.width, height: pair.expected.height })
    expect(state.slots.B).toMatchObject({ width: pair.expected.width, height: pair.expected.height })
    await expect(compare.canvas).toBeVisible()
  })

  test('replaces the screenshot in a slot that was pressed, and only that one', async ({ compare }) => {
    await compare.loadPair(pair)
    await compare.copyToClipboard(pair.actual)

    await compare.paste()
    expect(slotNames(await compare.state())).toEqual({ A: pair.expected.name, B: pair.actual.name })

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
    expect((await compare.state()).slots.B?.name).toBe(pair.actual.name)
  })

  test('says so when a file has no size, and keeps the slot empty', async ({ compare }) => {
    await compare.chooseFile('Expected', {
      name: 'zero.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"/>'),
    })

    await expect(compare.slotError('Expected')).toHaveText('Could not load that file as an image.')
    expect((await compare.state()).slots.A).toBeNull()
  })
})
