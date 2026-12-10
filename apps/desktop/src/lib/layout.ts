export type NormalizationMode = 'match-height' | 'match-width' | 'fit' | 'stretch'

export interface ImageDimensions {
  width: number
  height: number
}

export interface PlacedImage extends ImageDimensions {
  x: number
  y: number
}

/** Where one image's label is drawn, and the text to draw there (trimmed; empty for a blank label). */
export interface PlacedLabel extends PlacedImage {
  text: string
}

/** The strip above the images that holds their labels: one area per image, spanning its cell. */
export interface LabelBand {
  /** The labels' font size, in canvas px. */
  fontSize: number
  /** Space kept clear inside each label area, so a long label's ellipsis stays off the edge. */
  padding: number
  areas: PlacedLabel[]
}

/**
 * The images side by side in one row. `cells`, `images` and the label areas have one entry
 * per image given, in the same order. Every number is a whole canvas pixel, so the canvas
 * can be exported exactly.
 */
export interface LayoutResult {
  canvas: ImageDimensions
  /** The space each image has, filled or letterboxed; for a missing image, its empty panel. */
  cells: PlacedImage[]
  /** Where each image is drawn within its cell, or null for a missing one. */
  images: (PlacedImage | null)[]
  /** Null when there are no labels to draw, and then no space is reserved. */
  labels: LabelBand | null
}

export interface LayoutOptions {
  /** Horizontal space between images, in px. */
  gap?: number
  /** Shared cell size used by 'fit' and 'stretch'. Defaults to the bounding box of the images. */
  fitCanvas?: ImageDimensions
  /** Each image's label, in order. A band is reserved above the images while any loaded one has text. */
  labels?: readonly string[]
}

const LABEL_FONT_FRACTION = 0.035
const LABEL_FONT_MIN = 14
const LABEL_FONT_MAX = 96

/**
 * The label's size for images drawn `contentHeight` canvas px tall. It follows the images,
 * not the window, so the canvas (and an export of it) doesn't change when the window does;
 * on screen it then looks the same whatever the resolution of the captures.
 */
export function labelMetrics(contentHeight: number): {
  fontSize: number
  height: number
  padding: number
} {
  const fontSize = Math.min(
    LABEL_FONT_MAX,
    Math.max(LABEL_FONT_MIN, Math.round(contentHeight * LABEL_FONT_FRACTION)),
  )
  return { fontSize, height: fontSize * 2, padding: Math.round(fontSize / 3) }
}

const DEFAULT_GAP = 4

interface Cell extends ImageDimensions {
  /** The image's own drawn rect within the cell (letterboxed for 'fit', equal to the cell otherwise). */
  draw: { x: number; y: number; width: number; height: number }
}

function scaleToHeight(image: ImageDimensions, targetHeight: number): ImageDimensions {
  return { width: image.width * (targetHeight / image.height), height: targetHeight }
}

function scaleToWidth(image: ImageDimensions, targetWidth: number): ImageDimensions {
  return { width: targetWidth, height: image.height * (targetWidth / image.width) }
}

function boundingBox(images: readonly ImageDimensions[]): ImageDimensions {
  return {
    width: Math.max(...images.map((image) => image.width)),
    height: Math.max(...images.map((image) => image.height)),
  }
}

function fitCell(image: ImageDimensions, cell: ImageDimensions): Cell {
  const scale = Math.min(cell.width / image.width, cell.height / image.height)
  const width = image.width * scale
  const height = image.height * scale
  return {
    ...cell,
    draw: { x: (cell.width - width) / 2, y: (cell.height - height) / 2, width, height },
  }
}

function fullCell(size: ImageDimensions): Cell {
  return { ...size, draw: { x: 0, y: 0, width: size.width, height: size.height } }
}

function cellsForMode(
  images: readonly ImageDimensions[],
  mode: NormalizationMode,
  options: LayoutOptions,
): Cell[] {
  switch (mode) {
    case 'match-height': {
      const targetHeight = Math.min(...images.map((image) => image.height))
      return images.map((image) => fullCell(scaleToHeight(image, targetHeight)))
    }
    case 'match-width': {
      const targetWidth = Math.min(...images.map((image) => image.width))
      return images.map((image) => fullCell(scaleToWidth(image, targetWidth)))
    }
    case 'fit': {
      const cellSize = options.fitCanvas ?? boundingBox(images)
      return images.map((image) => fitCell(image, cellSize))
    }
    case 'stretch': {
      const cellSize = options.fitCanvas ?? boundingBox(images)
      return images.map(() => fullCell(cellSize))
    }
  }
}

/** A cell with whole-pixel sizes: its own, and the image's drawn rect inside it. */
function wholePixels(cell: Cell): Cell {
  const width = Math.max(1, Math.round(cell.width))
  const height = Math.max(1, Math.round(cell.height))
  const drawWidth = Math.min(width, Math.max(1, Math.round(cell.draw.width)))
  const drawHeight = Math.min(height, Math.max(1, Math.round(cell.draw.height)))
  return {
    width,
    height,
    // Centered again after rounding, so a letterboxed image can't spill out of its cell.
    draw: {
      x: cell.draw.width === cell.width ? 0 : Math.round((width - drawWidth) / 2),
      y: cell.draw.height === cell.height ? 0 : Math.round((height - drawHeight) / 2),
      width: drawWidth,
      height: drawHeight,
    },
  }
}

/**
 * Lays the images out in one row. A missing image (null) gets an empty panel the size of
 * the first loaded image's cell, and never affects the loaded ones but to move them sideways: an export
 * leaves the panels out (see `exportStrips`) and relies on that. Needs one loaded image.
 */
export function computeLayout(
  images: readonly (ImageDimensions | null)[],
  mode: NormalizationMode,
  options: LayoutOptions = {},
): LayoutResult {
  const loaded = images.filter((image) => image !== null)
  if (loaded.length === 0) throw new Error('A layout needs at least one image')

  const gap = Math.round(options.gap ?? DEFAULT_GAP)
  const loadedCells = cellsForMode(loaded, mode, options).map(wholePixels)
  const contentHeight = Math.max(...loadedCells.map((cell) => cell.height))
  const texts = images.map((_, i) => options.labels?.[i]?.trim() ?? '')
  // Only a loaded image's label reserves the band: an export has the loaded images alone.
  const label = images.some((image, i) => image && texts[i] !== '') ? labelMetrics(contentHeight) : null
  const top = label?.height ?? 0

  const cells: PlacedImage[] = []
  const placed: (PlacedImage | null)[] = []
  let x = 0
  let next = 0
  for (const image of images) {
    const { width, height, draw } = image ? loadedCells[next++] : loadedCells[0]
    const y = top + Math.round((contentHeight - height) / 2)
    cells.push({ x, y, width, height })
    placed.push(image && { x: x + draw.x, y: y + draw.y, width: draw.width, height: draw.height })
    x += width + gap
  }

  return {
    canvas: { width: x - gap, height: top + contentHeight },
    cells,
    images: placed,
    labels: label && {
      fontSize: label.fontSize,
      padding: label.padding,
      areas: cells.map((cell, i) => ({ x: cell.x, y: 0, width: cell.width, height: label.height, text: texts[i] })),
    },
  }
}

/**
 * The factor to display a canvas at so it fits the available space, never enlarging it.
 * The canvas keeps its native size for annotation coordinates and export; only the
 * on-screen view is scaled. Unknown space (not measured yet) keeps native size.
 */
export function displayScale(canvas: ImageDimensions, available: ImageDimensions): number {
  if (!(available.width > 0) || !(available.height > 0)) return 1
  return Math.min(1, available.width / canvas.width, available.height / canvas.height)
}
