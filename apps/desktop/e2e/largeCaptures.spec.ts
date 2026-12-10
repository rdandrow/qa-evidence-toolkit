import { expect, test } from './fixtures'
import { pngSize } from './support/pixels'

test.describe('large captures', () => {
  // Four full-screen captures of a 5K display: the most Compare takes at once, of the
  // largest common kind.
  test('compares, annotates and exports four 5K captures at full size', async ({ compare }) => {
    const size = { width: 5120, height: 2880 }
    const buffer = await compare.drawnPng(size.width, size.height)
    await compare.addImageButton.click()
    await compare.addImageButton.click()
    for (const slot of ['Expected', 'Actual', 'Image 3', 'Image 4'] as const) {
      await compare.chooseFile(slot, { name: `${slot}.png`, mimeType: 'image/png', buffer })
    }
    await expect.poll(async () => (await compare.state()).layout?.images.filter(Boolean)).toHaveLength(4)
    await compare.canvasSettled()
    const image = (await compare.state()).layout!.images[3]!
    await compare.selectTool('Rectangle')
    await compare.drag({ x: image.x + 500, y: image.y + 500 }, { x: image.x + 2500, y: image.y + 1500 })
    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)

    const { png } = await compare.exportPng()

    const { layout } = await compare.state()
    expect(layout!.canvas.width).toBeGreaterThan(4 * size.width)
    expect(pngSize(png)).toEqual(layout!.canvas)
  })

  // Wide enough beside a tall one that Stretch needs more pixels than a canvas can have.
  test('says why when the image would be too large to export, and what to do', async ({ compare }) => {
    await compare.chooseFile('Expected', svg(2000, 30_000))
    await compare.chooseFile('Actual', svg(6000, 1000))
    await compare.chooseMode('Stretch')
    await compare.canvasSettled()
    const { width, height } = (await compare.state()).layout!.canvas

    await compare.exportButton.click()

    await expect(compare.exportStatus).toContainText(`${width} × ${height} pixels is too large an image. Try Match height or Match width.`)
    await compare.chooseMode('Match width')
    await compare.canvasSettled()
    const { png } = await compare.exportPng()
    expect(pngSize(png)).toEqual((await compare.state()).layout!.canvas)
  })

  test('exports one capture that fits, however large its empty neighbour makes the canvas', async ({ compare }) => {
    await compare.chooseFile('Expected', svg(5000, 30_000))
    await compare.canvasSettled()

    const { png } = await compare.exportPng()

    const { layout } = await compare.state()
    expect(layout!.canvas.width * layout!.canvas.height).toBeGreaterThan(16_384 * 16_384)
    expect(pngSize(png)).toEqual({ width: 5000, height: layout!.canvas.height })
  })
})

/** A capture of any size, for a fraction of the bytes. */
function svg(width: number, height: number) {
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#336699"/></svg>`
  return { name: `${width}x${height}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from(source) }
}
