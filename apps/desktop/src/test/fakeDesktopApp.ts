import { vi } from 'vitest'
import type { DesktopApp, MenuCommand } from '../lib/desktopApp'

/** Puts a stand-in for the desktop app's bridge on the window, until the test ends (`setup.ts`). */
export function fakeDesktopApp() {
  const handlers = new Set<(command: MenuCommand) => void>()
  const app = {
    systemVersion: '26.1.0',
    saveImage: vi.fn<DesktopApp['saveImage']>(() => Promise.resolve({ status: 'cancelled' })),
    saveReport: vi.fn<DesktopApp['saveReport']>(() => Promise.resolve({ status: 'cancelled' })),
    openImages: vi.fn<DesktopApp['openImages']>(() => Promise.resolve({ files: [], leftOut: 0 })),
    setMenuState: vi.fn<DesktopApp['setMenuState']>(),
    setUnexportedWork: vi.fn<DesktopApp['setUnexportedWork']>(),
    onCommand: vi.fn<DesktopApp['onCommand']>((handler) => {
      handlers.add(handler)
      return () => void handlers.delete(handler)
    }),
  }
  window.desktopApp = app
  return { ...app, choose: (command: MenuCommand) => handlers.forEach((handler) => handler(command)), handlers }
}
