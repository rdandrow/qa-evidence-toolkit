/** An image as raw pixels: 4 bytes (RGBA) per pixel, row by row. */
export interface Pixels {
  width: number
  height: number
  data: Buffer
}

export interface PixelDifference {
  /** Pixels where any channel differs by more than the tolerance. */
  different: number
  /** The largest difference in any one channel, 0 to 255. */
  largest: number
}

/** The PNG's size, read from its header (signature, then IHDR: width at 16, height at 20). */
export function pngSize(png: Buffer): { width: number; height: number } {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
}

/** How two images of the same size differ, pixel by pixel. Throws if their sizes differ. */
export function pixelDifference(a: Pixels, b: Pixels, tolerance = 0): PixelDifference {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`Sizes differ: ${a.width}x${a.height} and ${b.width}x${b.height}`)
  }
  let different = 0
  let largest = 0
  for (let pixel = 0; pixel < a.data.length; pixel += 4) {
    let worst = 0
    for (let channel = 0; channel < 4; channel++) {
      worst = Math.max(worst, Math.abs(a.data[pixel + channel] - b.data[pixel + channel]))
    }
    if (worst > tolerance) different++
    largest = Math.max(largest, worst)
  }
  return { different, largest }
}
