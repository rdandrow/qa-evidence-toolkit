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
  a: PlacedLabel
  b: PlacedLabel
}

/** Every number is a whole canvas pixel, so the canvas can be exported exactly. */
export interface LayoutResult {
  canvas: ImageDimensions
  a: PlacedImage
  b: PlacedImage
  /** Null when there are no labels to draw, and then no space is reserved. */
  labels: LabelBand | null
}

export interface LayoutOptions {
  /** Horizontal space between the two images, in px. */
  gap?: number
  /** Shared cell size used by 'fit' and 'stretch'. Defaults to the bounding box of both images. */
  fitCanvas?: ImageDimensions
  /** Each image's label. A band is reserved above the images while either has text. */
  labels?: { a: string; b: string }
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

function boundingBox(a: ImageDimensions, b: ImageDimensions): ImageDimensions {
  return { width: Math.max(a.width, b.width), height: Math.max(a.height, b.height) }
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
  a: ImageDimensions,
  b: ImageDimensions,
  mode: NormalizationMode,
  options: LayoutOptions,
): { a: Cell; b: Cell } {
  switch (mode) {
    case 'match-height': {
      const targetHeight = Math.min(a.height, b.height)
      return { a: fullCell(scaleToHeight(a, targetHeight)), b: fullCell(scaleToHeight(b, targetHeight)) }
    }
    case 'match-width': {
      const targetWidth = Math.min(a.width, b.width)
      return { a: fullCell(scaleToWidth(a, targetWidth)), b: fullCell(scaleToWidth(b, targetWidth)) }
    }
    case 'fit': {
      const cellSize = options.fitCanvas ?? boundingBox(a, b)
      return { a: fitCell(a, cellSize), b: fitCell(b, cellSize) }
    }
    case 'stretch': {
      const cellSize = options.fitCanvas ?? boundingBox(a, b)
      return { a: fullCell(cellSize), b: fullCell(cellSize) }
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

export function computeLayout(
  a: ImageDimensions,
  b: ImageDimensions,
  mode: NormalizationMode,
  options: LayoutOptions = {},
): LayoutResult {
  const gap = Math.round(options.gap ?? DEFAULT_GAP)
  const sized = cellsForMode(a, b, mode, options)
  const cells = { a: wholePixels(sized.a), b: wholePixels(sized.b) }
  const contentHeight = Math.max(cells.a.height, cells.b.height)
  const hasLabels = Boolean(options.labels?.a.trim() || options.labels?.b.trim())
  const label = hasLabels ? labelMetrics(contentHeight) : null
  const top = label?.height ?? 0

  const aOriginY = top + Math.round((contentHeight - cells.a.height) / 2)
  const bOriginX = cells.a.width + gap
  const bOriginY = top + Math.round((contentHeight - cells.b.height) / 2)

  return {
    canvas: { width: cells.a.width + gap + cells.b.width, height: top + contentHeight },
    a: {
      x: cells.a.draw.x,
      y: aOriginY + cells.a.draw.y,
      width: cells.a.draw.width,
      height: cells.a.draw.height,
    },
    b: {
      x: bOriginX + cells.b.draw.x,
      y: bOriginY + cells.b.draw.y,
      width: cells.b.draw.width,
      height: cells.b.draw.height,
    },
    labels: label && {
      fontSize: label.fontSize,
      padding: label.padding,
      a: { x: 0, y: 0, width: cells.a.width, height: label.height, text: options.labels?.a.trim() ?? '' },
      b: { x: bOriginX, y: 0, width: cells.b.width, height: label.height, text: options.labels?.b.trim() ?? '' },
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
