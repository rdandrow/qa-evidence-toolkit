import { expect, test } from '@playwright/test'

/** Declared here and called from a spec: the JSON report names this file, not the spec, for it. */
export function sharedTests() {
  test('comes from a helper', () => {
    expect(1).toBe(1)
  })
}
