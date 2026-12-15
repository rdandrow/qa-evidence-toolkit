import type { ElectronApplication, Page } from '@playwright/test'
import type { MenuCommand } from '../src/lib/desktopApp'

/**
 * What's around the page: the menu bar, the native dialogs and the window. Key presses that
 * Playwright makes go to the page and never reach a macOS menu, so menu items are clicked.
 */
export class DesktopShell {
  readonly app: ElectronApplication
  readonly window: Page

  constructor(app: ElectronApplication, window: Page) {
    this.app = app
    this.window = window
  }

  /**
   * Everything that went wrong in the page, such as something its security policy blocked.
   * Loads the page again first: its first load may be over before anything could listen.
   */
  async errorsWhileLoading(): Promise<string[]> {
    const errors: string[] = []
    this.window.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    this.window.on('pageerror', (error) => errors.push(error.message))
    await this.window.reload()
    await this.window.getByRole('main').waitFor()
    return errors
  }

  /**
   * Runs `save` and waits for the Save dialog it brings up. With no `answer` the dialog stays
   * open, as while someone types a file name.
   */
  async openSaveDialog(save: () => Promise<void>, answer?: string) {
    // In place before `save` runs, or the real dialog would open.
    await this.app.evaluate(({ dialog }, filePath) => {
      const opened = new Promise<void>((resolve) => {
        dialog.showSaveDialog = () => {
          resolve()
          return filePath ? Promise.resolve({ canceled: false, filePath }) : new Promise(() => {})
        }
      })
      Object.assign(globalThis, { saveDialogOpened: opened })
    }, answer)
    await save()
    await this.app.evaluate(() => (globalThis as { saveDialogOpened?: Promise<void> }).saveDialogOpened)
  }

  async chooseMenuItem(id: MenuCommand) {
    await this.app.evaluate(({ Menu }, item) => Menu.getApplicationMenu()?.getMenuItemById(item)?.click(), id)
  }

  async menuItemEnabled(id: MenuCommand): Promise<boolean | undefined> {
    return this.app.evaluate(({ Menu }, item) => Menu.getApplicationMenu()?.getMenuItemById(item)?.enabled, id)
  }

  /** What a menu item says, as the menu bar shows it. */
  async menuItemLabel(id: MenuCommand): Promise<string | undefined> {
    return this.app.evaluate(({ Menu }, item) => Menu.getApplicationMenu()?.getMenuItemById(item)?.label, id)
  }

  /** Answers the next Save dialogs with this path, or cancels them. The real one can't be driven. */
  async answerSaveDialog(filePath: string | null) {
    await this.app.evaluate(({ dialog }, answer) => {
      const shell = globalThis as { saveDialogsAnswered?: number }
      dialog.showSaveDialog = () => {
        shell.saveDialogsAnswered = (shell.saveDialogsAnswered ?? 0) + 1
        return Promise.resolve({ canceled: answer === null, filePath: answer ?? '' })
      }
    }, filePath)
  }

  /**
   * How many Save dialogs `answerSaveDialog` has answered. A cancelled one shows nothing on the
   * page, so this is the only sign that it's over.
   */
  async saveDialogsAnswered(): Promise<number> {
    return this.app.evaluate(() => (globalThis as { saveDialogsAnswered?: number }).saveDialogsAnswered ?? 0)
  }

  async answerOpenDialog(filePaths: string[]) {
    await this.app.evaluate(({ dialog }, answer) => {
      dialog.showOpenDialog = () => Promise.resolve({ canceled: answer.length === 0, filePaths: answer })
    }, filePaths)
  }

  /** Answers the question about closing, and says later how often it was asked. */
  async answerCloseQuestion(answer: 'cancel' | 'close') {
    await this.app.evaluate(({ dialog }, choice) => {
      const asked = { times: 0 }
      Object.assign(globalThis, { closeQuestion: asked })
      dialog.showMessageBox = (...args: unknown[]) => {
        asked.times += 1
        const { buttons = [] } = args.at(-1) as Electron.MessageBoxOptions
        const response = buttons.findIndex((label) => label.startsWith(choice === 'close' ? 'Close' : 'Cancel'))
        return Promise.resolve({ response, checkboxChecked: false })
      }
    }, answer)
  }

  async timesAskedToClose(): Promise<number> {
    return this.app.evaluate(
      () => (globalThis as { closeQuestion?: { times: number } }).closeQuestion?.times ?? 0,
    )
  }

  /** Closes the window (⌘W, the red button) or quits (⌘Q). Returns before it's done. */
  async leave(how: 'close' | 'quit') {
    await this.app.evaluate(({ app, BrowserWindow }, way) => {
      // After this call has returned: the app may be gone right away.
      setTimeout(() => {
        if (way === 'quit') app.quit()
        else BrowserWindow.getAllWindows()[0].close()
        Object.assign(globalThis, { triedToLeave: true })
      }, 50)
    }, how)
  }

  /** Whether a `leave` has happened and the app is still there. Throws once it has ended. */
  async stayedOpen(): Promise<boolean> {
    return this.app.evaluate(() => 'triedToLeave' in globalThis)
  }

  async minimize() {
    await this.app.evaluate(
      ({ BrowserWindow }) =>
        new Promise<void>((resolve) => {
          const [window] = BrowserWindow.getAllWindows()
          window.once('minimize', () => resolve())
          window.minimize()
        }),
    )
  }

  async minimized(): Promise<boolean> {
    return this.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized())
  }

  /** Resolves when the app has ended. */
  async ended() {
    if (this.app.process().exitCode === null) await this.app.waitForEvent('close')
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
