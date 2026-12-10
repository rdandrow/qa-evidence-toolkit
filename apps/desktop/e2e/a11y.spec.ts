import { pair } from './data/samples'
import { expect, test } from './fixtures'

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${colorScheme}`, { tag: '@a11y' }, () => {
    test.use({ colorScheme })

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

    test('the shortcuts panel and a problem in the header have no detectable problems', async ({ compare, scanA11y }) => {
      await compare.loadPair(pair)
      await compare.dropOnPage(pair.actual)
      await expect(compare.exportStatus).not.toBeEmpty()
      await compare.shortcutsButton.click()
      await expect(compare.shortcutsPanel).toBeVisible()

      expect(await scanA11y()).toEqual([])
    })
  })
}
