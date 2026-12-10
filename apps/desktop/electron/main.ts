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
import { menuTemplate, NEEDS_IMAGE, routeCommand } from './menu'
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

// Must happen before the app is ready. `secure` gives the page the clipboard.
protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

let mainWindow: BrowserWindow | null = null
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
  window.once('ready-to-show', () => window.show())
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
    },
    app.getPath('downloads'),
  )

  ipcMain.handle(CHANNELS.saveImage, (event, name: unknown, png: unknown) => {
    requireAppPage(event)
    return files.saveImage(name, png)
  })
  ipcMain.handle(CHANNELS.openImages, (event, most: unknown) => {
    requireAppPage(event)
    return files.openImages(most)
  })
  ipcMain.on(CHANNELS.hasImage, (event, hasImage: unknown) => {
    requireAppPage(event)
    for (const id of NEEDS_IMAGE) {
      const item = Menu.getApplicationMenu()?.getMenuItemById(id)
      if (item) item.enabled = hasImage === true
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
