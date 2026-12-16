import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  net,
  protocol,
  session,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from 'electron'
import { APP_SCHEME, APP_URL, appFile } from './appFiles'
import { CHANNELS } from './channels'
import { createFiles, IMAGE_EXTENSIONS } from './files'
import { menuItemStates, menuTemplate, routeCommand } from './menu'
import { allowsPermission, CONTENT_SECURITY_POLICY, isAppPage } from './security'

/**
 * The desktop app's main process: one window showing the built page. This file only wires
 * Electron to the modules beside it, which hold the rules and are unit tested; the desktop
 * end-to-end tests (`e2e-desktop`) cover the wiring.
 */

// Built to dist-electron/, beside the page's own build.
const here = import.meta.dirname
// The end-to-end tests run the test build of the page. A packaged app only ever shows its own.
const testPage = app.isPackaged ? undefined : process.env.COMPARE_PAGE_DIR
const pageFolder = path.resolve(here, '..', testPage ?? 'dist')

app.setName('QA Evidence Toolkit')
if (testPage && process.platform === 'darwin') app.setActivationPolicy('accessory')

// Must happen before the app is ready. `secure` gives the page the clipboard.
protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

let mainWindow: BrowserWindow | null = null
/** Whether closing would lose work, as the page last said. */
let unexportedWork = false
let files: ReturnType<typeof createFiles>

async function servePage(request: Request): Promise<Response> {
  const file = appFile(pageFolder, request.url)
  if (!file) return new Response('Not found', { status: 404 })
  try {
    const response = await net.fetch(pathToFileURL(file).toString())
    const headers = new Headers(response.headers)
    headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY)
    return new Response(response.body, { status: response.status, headers })
  } catch {
    return new Response('Not found', { status: 404 })
  }
}

let closing = false

/** Closes the window once nothing would be lost by it, or the person says to. */
async function closeSafely(window: BrowserWindow) {
  if (closing) return
  closing = true
  try {
    if (files.isSaving()) {
      await files.finishSaving()
      // The page hears that the file is saved, and answers whether anything is left unexported.
      // Its answer is here once it has also answered this.
      await window.webContents.executeJavaScript('undefined')
    }
    if (unexportedWork) {
      // The question is a sheet on the window, so the window has to be there to see.
      if (window.isMinimized()) window.restore()
      if (process.platform === 'darwin' && app.isHidden()) app.show()
      if (!(await files.confirmClose())) return
    }
    window.destroy()
  } finally {
    closing = false
  }
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 720,
    minHeight: 480,
    show: false,
    // The page's own background (`--app` in src/index.css), so it doesn't flash while loading.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c1e' : '#e9e9eb',
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })
  mainWindow = window
  // Tests run beside someone's work: their windows don't take the keyboard.
  window.once('ready-to-show', () => (testPage ? window.showInactive() : window.show()))
  // Quitting closes the window too, so this covers both. Closing the window then ends the app.
  window.on('close', (event) => {
    if (!unexportedWork && !files.isSaving()) return
    event.preventDefault()
    void closeSafely(window)
  })
  window.on('closed', () => {
    mainWindow = null
  })
  void window.loadURL(APP_URL)
}

// Nothing but the app's page is ever shown, in this window or another.
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event) => {
    if (!isAppPage(event.url)) event.preventDefault()
  })
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
})

function requireAppPage(event: IpcMainEvent | IpcMainInvokeEvent) {
  if (!isAppPage(event.senderFrame?.url)) throw new Error('Not allowed')
}

function connectPage() {
  files = createFiles(
    {
      async save(defaultPath) {
        const options = { defaultPath, filters: [{ name: 'PNG image', extensions: ['png'] }] }
        const { canceled, filePath } = await (mainWindow
          ? dialog.showSaveDialog(mainWindow, options)
          : dialog.showSaveDialog(options))
        return canceled || !filePath ? null : filePath
      },
      async saveFolder(defaultPath) {
        // A Save dialog, not an Open one: the person names the new folder, as they name a file.
        const options = { defaultPath, buttonLabel: 'Export', nameFieldLabel: 'Folder name:' }
        const { canceled, filePath } = await (mainWindow
          ? dialog.showSaveDialog(mainWindow, options)
          : dialog.showSaveDialog(options))
        return canceled || !filePath ? null : filePath
      },
      async open(defaultPath) {
        const options: Electron.OpenDialogOptions = {
          defaultPath,
          properties: ['openFile', 'multiSelections'],
          filters: [{ name: 'Images', extensions: IMAGE_EXTENSIONS }],
        }
        const { canceled, filePaths } = await (mainWindow
          ? dialog.showOpenDialog(mainWindow, options)
          : dialog.showOpenDialog(options))
        return canceled ? [] : filePaths
      },
      async confirmClose() {
        const options: Electron.MessageBoxOptions = {
          type: 'warning',
          message: 'Close without exporting?',
          detail: 'Some of your comparison or report hasn’t been exported or copied. Closing will lose it.',
          buttons: ['Cancel', 'Close Without Exporting'],
          defaultId: 0,
          cancelId: 0,
        }
        const { response } = await (mainWindow
          ? dialog.showMessageBox(mainWindow, options)
          : dialog.showMessageBox(options))
        return response === 1
      },
    },
    app.getPath('downloads'),
  )

  ipcMain.handle(CHANNELS.saveImage, (event, name: unknown, png: unknown) => {
    requireAppPage(event)
    return files.saveImage(name, png)
  })
  ipcMain.handle(CHANNELS.saveReport, (event, folder: unknown, reportFiles: unknown) => {
    requireAppPage(event)
    return files.saveReport(folder, reportFiles)
  })
  ipcMain.handle(CHANNELS.openImages, (event, most: unknown) => {
    requireAppPage(event)
    return files.openImages(most)
  })
  ipcMain.on(CHANNELS.unexportedWork, (event, unexported: unknown) => {
    requireAppPage(event)
    unexportedWork = unexported === true
  })
  ipcMain.on(CHANNELS.menuState, (event, state: unknown) => {
    requireAppPage(event)
    for (const [id, { label, enabled }] of Object.entries<{ label?: string; enabled: boolean }>(menuItemStates(state))) {
      const item = Menu.getApplicationMenu()?.getMenuItemById(id)
      if (!item) continue
      item.enabled = enabled
      if (label !== undefined) item.label = label
    }
  })
}

// One window, with work that isn't saved anywhere: the app ends with it.
app.on('window-all-closed', () => app.quit())

void app.whenReady().then(() => {
  protocol.handle(APP_SCHEME, servePage)
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) =>
    callback(allowsPermission(permission, details.requestingUrl)),
  )
  session.defaultSession.setPermissionCheckHandler((_contents, permission, origin) =>
    allowsPermission(permission, origin),
  )
  connectPage()
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(
      menuTemplate({
        send: (command) =>
          routeCommand(command, files.isAsking(), {
            toPage: (chosen) => mainWindow?.webContents.send(CHANNELS.command, chosen),
            toNative: (action) => Menu.sendActionToFirstResponder(action),
          }),
        development: !app.isPackaged,
      }),
    ),
  )
  createWindow()
})
