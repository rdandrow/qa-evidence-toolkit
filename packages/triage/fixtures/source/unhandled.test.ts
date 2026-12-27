import { expect, it } from 'vitest'

it('passes, and leaves an error behind', () => {
  void Promise.reject(new Error('connect ECONNREFUSED 127.0.0.1:53211'))
  expect(1).toBe(1)
})
