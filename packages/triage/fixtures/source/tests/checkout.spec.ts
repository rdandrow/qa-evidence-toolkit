import { expect, test } from '@playwright/test'
import { sharedTests } from './shared'

sharedTests()

test.describe(() => {
  test('is in an unnamed group', () => {
    expect(1).toBe(1)
  })
})

test('fails twice in one attempt', () => {
  expect.soft(1, 'first').toBe(2)
  expect.soft(3, 'second').toBe(4)
})
