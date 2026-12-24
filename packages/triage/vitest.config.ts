import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    name: 'triage',
    environment: 'node',
    // Not `fixtures/source`: those are the made-up tests the sample reports came from.
    include: ['src/**/*.test.ts'],
  },
})
