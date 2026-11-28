import { defineConfig } from 'vitest/config'

// Single entry point for the whole monorepo: each workspace keeps its own Vite/Vitest
// config (plugins, environment, setup files) and is listed here as a project.
export default defineConfig({
  test: {
    projects: ['apps/*', 'packages/*'],
  },
})
