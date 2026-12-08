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
