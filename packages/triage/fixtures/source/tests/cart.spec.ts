import { writeFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

// No test opens a page, so no browser is needed: only the reports matter.
test.describe('cart', () => {
  test('adds an item', () => {
    expect(1).toBe(1)
  })

  test.describe('totals', () => {
    test('fails in webkit only', () => {
      expect(test.info().project.name, 'total <&>').toBe('chromium')
    })
  })

  test('passes on retry', async () => {
    const path = test.info().outputPath('trace.zip')
    writeFileSync(path, 'not a real trace')
    test.info().attachments.push({ name: 'trace', path, contentType: 'application/zip' })
    expect(test.info().retry).toBe(1)
  })

  test.skip('is skipped', () => {})

  test('fails as expected', () => {
    test.fail()
    expect(1).toBe(2)
  })

  test('passes unexpectedly', () => {
    test.fail()
    expect(1).toBe(1)
  })

  test('times out', async () => {
    await new Promise(() => {})
  })
})
