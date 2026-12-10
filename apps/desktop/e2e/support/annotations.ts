import type { Annotation } from '../../src/lib/annotations'
import type { TestState } from '../../src/store/testState'

/** The annotations of one kind, typed as that kind, so a spec can read its fields. */
export function shapes<K extends Annotation['kind']>(state: TestState, kind: K): Extract<Annotation, { kind: K }>[] {
  return state.annotations.filter((a): a is Extract<Annotation, { kind: K }> => a.kind === kind)
}

/** How far a point's canvas coordinates can be from the request: screen pixels are whole. */
export function screenPixels(state: TestState, count = 1): number {
  return count / state.scale
}

/** Where the first annotation's origin is within the nth image (from 0), as fractions of its size. */
export function positionOnImage(state: TestState, index: number): { x: number; y: number } {
  const image = state.layout?.images[index]
  const [first] = state.annotations
  if (!image || !first) throw new Error('Needs the image and an annotation')
  return { x: (first.x - image.x) / image.width, y: (first.y - image.y) / image.height }
}

/** Where the first annotation's origin is within the Actual image. */
export function positionOnActual(state: TestState): { x: number; y: number } {
  return positionOnImage(state, 1)
}
