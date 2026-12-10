import { mixed, pair, retina, tall } from './data/samples'
import { expect, test } from './fixtures'

test.describe('opening Compare', () => {
  test('starts with two empty slots and no canvas', async ({ compare, page }) => {
    await expect(page).toHaveTitle('Compare - QA Evidence Toolkit')
    await expect(compare.slot('Expected')).toBeVisible()
    await expect(compare.slot('Actual')).toBeVisible()
    // Slots are found by test id; this is the check that each also has its accessible name.
    await expect(compare.slotByName('Expected')).toHaveCount(1)
    await expect(compare.slotByName('Actual')).toHaveCount(1)
    await expect(compare.canvas).toHaveCount(0)
    await expect.poll(() => compare.state()).toMatchObject({ slots: { A: null, B: null }, layout: null, annotations: [] })
  })

  test('shows two screenshots side by side, scaled to fit the window', async ({ compare, page }) => {
    await compare.loadPair(pair)

    await expect(compare.slotPreview('Expected')).toBeVisible()
    await expect(compare.slotPreview('Actual')).toBeVisible()
    const state = await compare.state()
    expect(state.slots).toEqual({
      A: { name: pair.expected.name, width: pair.expected.width, height: pair.expected.height },
      B: { name: pair.actual.name, width: pair.actual.width, height: pair.actual.height },
    })
    // Match height is the default: both keep their size, with the gap between them and the
    // label band above.
    expect(state.layout?.canvas.height).toBe(pair.expected.height + state.layout!.labels!.areas[0].height)
    expect(state.layout?.canvas.width).toBeGreaterThan(pair.expected.width + pair.actual.width)
    // The canvas keeps its native size and is only displayed smaller, in whole pixels.
    expect(state.scale).toBeGreaterThan(0)
    expect(state.scale).toBeLessThan(1)
    const viewport = page.viewportSize()!
    await expect
      .poll(() => compare.canvasSizeOnScreen())
      .toEqual({
        width: Math.floor(state.layout!.canvas.width * state.scale),
        height: Math.floor(state.layout!.canvas.height * state.scale),
      })
    expect((await compare.canvasSizeOnScreen()).width).toBeLessThanOrEqual(viewport.width)
    expect((await compare.canvasSizeOnScreen()).height).toBeLessThanOrEqual(viewport.height * 0.75)
  })

  test('keeps a tall comparison within three quarters of the window height', async ({ compare, page }) => {
    await compare.loadPair(tall)

    const { layout, scale } = await compare.state()
    const limit = page.viewportSize()!.height * 0.75
    // Tall enough that the height, not the width, decides the scale.
    expect(layout!.canvas.height).toBeGreaterThan(limit)
    expect(layout!.canvas.width * scale).toBeLessThan(page.viewportSize()!.width / 2)
    expect(scale).toBeCloseTo(limit / layout!.canvas.height, 5)
    expect((await compare.canvasSizeOnScreen()).height).toBe(Math.floor(limit))
  })

  for (const [name, samples] of Object.entries({ 'a phone beside a desktop capture': mixed, 'large retina captures': retina })) {
    test(`lays out ${name} with real sizes`, async ({ compare, page }) => {
      await compare.loadPair(samples)

      const { layout, scale } = await compare.state()
      const numbers = [layout!.canvas, layout!.images[0]!, layout!.images[1]!].flatMap((rect) => Object.values(rect))
      expect(numbers.every((n) => Number.isFinite(n) && n >= 0)).toBe(true)
      expect(layout!.images[0]!.height).toBeCloseTo(layout!.images[1]!.height, 5)
      // Every size is a whole pixel, and neither image is distorted beyond that rounding.
      expect(numbers.every(Number.isInteger)).toBe(true)
      const widthFor = (sample: { width: number; height: number }, height: number) => (height * sample.width) / sample.height
      expect(Math.abs(layout!.images[0]!.width - widthFor(samples.expected, layout!.images[0]!.height))).toBeLessThanOrEqual(0.5)
      expect(Math.abs(layout!.images[1]!.width - widthFor(samples.actual, layout!.images[1]!.height))).toBeLessThanOrEqual(0.5)
      expect(scale).toBeLessThanOrEqual(1)
      const onScreen = await compare.canvasSizeOnScreen()
      expect(onScreen.width).toBeLessThanOrEqual(page.viewportSize()!.width)
      expect(onScreen.height).toBeGreaterThan(0)
    })
  }
})
