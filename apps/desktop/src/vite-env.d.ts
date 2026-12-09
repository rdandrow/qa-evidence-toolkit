import type { Finding } from '@qa-evidence-toolkit/core'
import type { TestState } from './store/testState'

declare global {
  interface ImportMetaEnv {
    /** 'true' only in the build the end-to-end tests run against (`.env.e2e`). */
    readonly VITE_E2E?: string
  }

  interface Window {
    /** Present only in the e2e build. See `store/testState.ts`. */
    __compareTest?: {
      state: () => TestState
      /** Exports the canvas and builds Compare's finding stub from it, or null with no canvas. */
      findingStub: () => Finding | null
    }
  }
}
