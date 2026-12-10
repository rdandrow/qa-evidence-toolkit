import type { ElectronApplication, Page } from '@playwright/test'
import type { MenuCommand } from '../src/lib/desktopApp'

/**
 * What's around the page: the menu bar, the native dialogs and the window. Key presses that
 * Playwright makes go to the page and never reach a macOS menu, so menu items are clicked.
 */
export class DesktopShell {
  readonly app: ElectronApplication
  readonly window: Page
  /** Everything the page logged as an error, such as something its security policy blocked. */
  readonly errors: string[] = []

  constructor(app: ElectronApplication, window: Page) {
    this.app = app
    this.window = window
    window.on('console', (message) => {
      if (message.type() === 'error') this.errors.push(message.text())
    })
    window.on('pageerror', (error) => this.errors.push(error.message))
  }

  async chooseMenuItem(id: MenuCommand) {
    await this.app.evaluate(({ Menu }, item) => Menu.getApplicationMenu()?.getMenuItemById(item)?.click(), id)
  }

  async menuItemEnabled(id: MenuCommand): Promise<boolean | undefined> {
    return this.app.evaluate(({ Menu }, item) => Menu.getApplicationMenu()?.getMenuItemById(item)?.enabled, id)
  }

  /** Answers the next Save dialogs with this path, or cancels them. The real one can't be driven. */
  async answerSaveDialog(filePath: string | null) {
    await this.app.evaluate(({ dialog }, answer) => {
      dialog.showSaveDialog = () => Promise.resolve({ canceled: answer === null, filePath: answer ?? '' })
    }, filePath)
  }

  async answerOpenDialog(filePaths: string[]) {
    await this.app.evaluate(({ dialog }, answer) => {
      dialog.showOpenDialog = () => Promise.resolve({ canceled: answer.length === 0, filePaths: answer })
    }, filePaths)
  }

  /** What Edit > Paste does, with whatever is on the Mac's clipboard. */
  async paste() {
    await this.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.paste())
  }

  async windowCount(): Promise<number> {
    return this.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
  }

  /** What the page can reach beyond itself. */
  async pageReach() {
    return this.window.evaluate(async () => ({
      address: location.href,
      secureContext: isSecureContext,
      node: 'require' in window || 'process' in window,
      // Which rule of the security policy stops a request. A request can fail for other
      // reasons too (cross-origin rules, no connection), so the failure alone proves nothing.
      networkStoppedBy: await new Promise<string>((resolve) => {
        document.addEventListener('securitypolicyviolation', (event) => resolve(event.effectiveDirective), { once: true })
        const settled = () => setTimeout(() => resolve('nothing'), 100)
        fetch('https://example.com/', { mode: 'no-cors' }).then(settled, settled)
      }),
      clipboardRead: await navigator.clipboard.readText().then(
        () => true,
        () => false,
      ),
      popup: window.open('https://example.com/') !== null,
    }))
  }

  /**
   * Tries to send the window to another site, as a stray link would, and says whether the app
   * stopped it. Asked of Electron: Playwright waits for a stopped navigation to finish.
   */
  async stopsLeaving(): Promise<boolean> {
    const stopped = this.app.evaluate(
      ({ BrowserWindow }) =>
        new Promise<boolean>((resolve) => {
          // After the app's own listener, so this sees what it decided.
          BrowserWindow.getAllWindows()[0].webContents.once('will-navigate', (event) => resolve(event.defaultPrevented))
        }),
    )
    await this.window.evaluate(() => {
      setTimeout(() => (location.href = 'https://example.com/'), 100)
    })
    return stopped
  }
}
