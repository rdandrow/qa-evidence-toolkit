/**
 * The one font everything on the canvas is drawn in: labels, text annotations and marker
 * numerals (suite handoff, section 7.1). It's bundled (`@fontsource/inter`, imported in
 * `main.tsx`), so an export looks the same on every machine, Linux CI included, where a
 * system font such as Arial may be missing or substituted.
 */
export const CANVAS_FONT_FAMILY = 'Inter'

/** Regular for labels and text, bold for marker numerals. `main.tsx` imports each one's CSS. */
export const CANVAS_FONT_WEIGHTS = [400, 700] as const

/**
 * Loads every face of the canvas font before anything is drawn: each weight comes as
 * several unicode-range subsets (Latin, Latin Extended, Cyrillic, Greek, Vietnamese).
 * Konva measures text once, and a canvas doesn't redraw when a font arrives, so a subset
 * the browser fetched only on first use would leave that text in a fallback font. About
 * 190 KB in all, served with the app.
 */
export async function loadCanvasFont(faces: Iterable<FontFace> = document.fonts) {
  const weights: readonly string[] = CANVAS_FONT_WEIGHTS.map(String)
  const ours = [...faces].filter(
    (face) => face.family.replace(/["']/g, '') === CANVAS_FONT_FAMILY && weights.includes(face.weight),
  )
  for (const weight of weights) {
    // The browser would quietly use the nearest weight it has (a fake bold), so say so.
    if (!ours.some((face) => face.weight === weight)) {
      throw new Error(`The canvas font (${weight} ${CANVAS_FONT_FAMILY}) is not bundled`)
    }
  }
  await Promise.all(ours.map((face) => face.load()))
}
