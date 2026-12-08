import { pair } from './data/samples'
import { expect, test } from './fixtures'

test.describe('accessibility', { tag: '@a11y' }, () => {
  test('the empty page has no detectable problems', async ({ compare, scanA11y }) => {
    await expect(compare.slot('Expected')).toBeVisible()

    expect(await scanA11y()).toEqual([])
  })

  test('the page with a comparison, a selection and an error has no detectable problems', async ({ compare, scanA11y }) => {
    await compare.loadPair(pair)
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
    await compare.dropFile('Actual', { name: 'notes.txt', mimeType: 'text/plain', text: 'hello' })
    await expect(compare.slotError('Actual')).toBeVisible()

    expect(await scanA11y()).toEqual([])
  })
})
