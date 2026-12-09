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
 * Loads the canvas font before anything is drawn. A canvas doesn't redraw when a web font
 * arrives later, so Konva would keep the fallback it measured and drew with.
 */
export async function loadCanvasFont(fonts: Pick<FontFaceSet, 'load'> = document.fonts) {
  await Promise.all(
    CANVAS_FONT_WEIGHTS.map(async (weight) => {
      // The browser answers with the nearest face it has, so check it's this weight: a
      // missing bold would otherwise "load" as the regular face, and be drawn fake-bold.
      const faces = await fonts.load(`${weight} 16px ${CANVAS_FONT_FAMILY}`)
      if (!faces.some((face) => face.weight === String(weight))) {
        throw new Error(`The canvas font (${weight} ${CANVAS_FONT_FAMILY}) did not load`)
      }
    }),
  )
}
