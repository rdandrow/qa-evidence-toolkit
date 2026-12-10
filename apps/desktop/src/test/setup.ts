import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => {
  cleanup()
  // A stand-in desktop app (`fakeDesktopApp`) would change what the next test sees. The Electron
  // tests run in Node, with no window.
  if (typeof window !== 'undefined') delete window.desktopApp
})
