import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApp, MenuCommand } from '../src/lib/desktopApp'
import { CHANNELS } from './channels'

/** Everything the page gets from the desktop app: these few calls, and nothing of Electron's. */
const desktopApp: DesktopApp = {
  // The real macOS version (`os.release()` gives the kernel's); a sandboxed preload has it.
  systemVersion: process.getSystemVersion(),
  saveImage: (name, png) => ipcRenderer.invoke(CHANNELS.saveImage, name, png),
  saveReport: (folder, files) => ipcRenderer.invoke(CHANNELS.saveReport, folder, files),
  openImages: (most) => ipcRenderer.invoke(CHANNELS.openImages, most),
  setHasImage: (hasImage) => ipcRenderer.send(CHANNELS.hasImage, hasImage),
  setUnexportedWork: (unexported) => ipcRenderer.send(CHANNELS.unexportedWork, unexported),
  onCommand: (handler) => {
    const listener = (_event: unknown, command: MenuCommand) => handler(command)
    ipcRenderer.on(CHANNELS.command, listener)
    return () => void ipcRenderer.off(CHANNELS.command, listener)
  },
}

contextBridge.exposeInMainWorld('desktopApp', desktopApp)
