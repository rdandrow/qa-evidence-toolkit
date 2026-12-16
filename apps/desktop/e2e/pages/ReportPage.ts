import { readFileSync } from 'node:fs'
import type { Locator, Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import type { Payload } from '../data/reportFiles'

/** A text field in the report form, by its label. */
export type ReportField = 'Title' | 'Summary' | 'Expected' | 'Actual' | 'Notes' | 'OS' | 'Browser' | 'App version' | 'Build' | 'URL'

/**
 * The Report tab. It shares the page with Compare (`ComparePage`): the tabs in the header
 * switch between them, and each keeps what it holds.
 */
export class ReportPage {
  readonly compareTab: Locator
  readonly reportTab: Locator
  readonly panel: Locator
  /** Compare's toolbar button that takes the comparison to Report. */
  readonly startReportButton: Locator
  readonly updateReportButton: Locator
  readonly startBlankButton: Locator
  readonly goToCompareButton: Locator
  readonly form: Locator
  readonly severity: Locator
  readonly attachments: Locator
  readonly addStepButton: Locator
  readonly useThisMachineButton: Locator
  /** The redacted Markdown, as text. */
  readonly markdown: Locator
  /** The placeholders the preview highlights. */
  readonly redactions: Locator
  readonly copyButton: Locator
  readonly exportButton: Locator
  /** How many values are redacted and kept, beside Export. */
  readonly redactionCount: Locator
  /** The redaction review's list of values found. */
  readonly found: Locator
  /** The saved safe list, under the review. */
  readonly keepListToggle: Locator
  readonly keepList: Locator
  readonly keepListEntries: Locator
  readonly addLogButton: Locator
  readonly logText: Locator
  readonly addPastedLogButton: Locator
  /** The header's message line. */
  readonly notice: Locator
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
    const tabs = page.getByRole('tablist', { name: 'Module' })
    this.compareTab = tabs.getByRole('tab', { name: 'Compare' })
    this.reportTab = tabs.getByRole('tab', { name: 'Report' })
    this.panel = page.getByRole('tabpanel', { name: 'Report' })
    this.startReportButton = page.getByRole('button', { name: 'Start report' })
    this.updateReportButton = page.getByRole('button', { name: 'Update report' })
    this.startBlankButton = this.panel.getByRole('button', { name: 'Start a blank report' })
    this.goToCompareButton = this.panel.getByRole('button', { name: 'Go to Compare' })
    this.form = this.panel.getByRole('form', { name: 'Report' })
    this.severity = this.form.getByRole('combobox', { name: 'Severity' })
    this.attachments = this.form.getByRole('group', { name: 'Attachments' })
    this.addStepButton = this.form.getByRole('button', { name: '+ Add step' })
    this.useThisMachineButton = this.form.getByRole('button', { name: 'Use this machine' })
    // The preview is one block of text with no role of its own.
    this.markdown = this.panel.getByTestId('report-markdown')
    // A `<mark>` has no implicit role in Chromium's accessibility tree, so no role locator finds it.
    this.redactions = this.markdown.locator('mark')
    this.copyButton = this.panel.getByRole('button', { name: 'Copy Markdown' })
    this.exportButton = this.panel.getByRole('button', { name: 'Export', exact: true })
    // Plain text beside the buttons, with no role of its own.
    this.redactionCount = this.panel.getByTestId('redaction-count')
    this.found = this.panel.getByRole('list', { name: 'Found in the report' })
    this.keepListToggle = this.panel.getByText(/^Safe list \(\d+\)$/)
    this.keepList = this.panel.getByRole('list', { name: 'Safe list' })
    this.keepListEntries = this.keepList.getByRole('listitem')
    this.addLogButton = this.attachments.getByRole('button', { name: 'Add log' })
    this.logText = this.attachments.getByRole('textbox', { name: 'Log text' })
    this.addPastedLogButton = this.attachments.getByRole('button', { name: 'Add', exact: true })
    this.notice = page.getByRole('status')
  }

  /** The preview's tab for a file the export writes: report.md, or a log or HAR beside it. */
  previewFile(name: string): Locator {
    return this.panel.getByRole('tablist', { name: 'Files' }).getByRole('tab', { name, exact: true })
  }

  /** The review's row for a value, by the text it shows. */
  foundRow(text: string): Locator {
    return this.found.getByRole('listitem').filter({ hasText: text })
  }

  /** A button in a value's row of the review: Keep, Redact, Add to safe list, Remove from safe list. */
  rowButton(text: string, name: string): Locator {
    return this.foundRow(text).getByRole('button', { name, exact: true })
  }

  /** The choice an email's "Add to safe list" opens in its row: this address, or everyone at its domain. */
  safeListChoice(text: string): Locator {
    return this.foundRow(text).getByRole('group', { name: 'Add to safe list' })
  }

  async cancelSafeListChoice(text: string) {
    await this.safeListChoice(text).getByRole('button', { name: 'Cancel' }).click()
  }

  /** The redaction review's height on screen, in CSS px. */
  async reviewHeight(): Promise<number> {
    return this.found.evaluate((list) => list.getBoundingClientRect().height)
  }

  async addPastedLog(text: string) {
    await this.addLogButton.click()
    await this.logText.fill(text)
    await this.addPastedLogButton.click()
  }

  async chooseHar(file: Payload) {
    await this.attachments.getByLabel('Choose a HAR file').setInputFiles(file)
  }

  /** Drops files anywhere on the report, as from the Finder. */
  async dropOnReport(...files: Payload[]) {
    await this.form.drop({ files })
  }

  /** Clicks Export in a browser and returns the downloaded zip's name and files, by their path in it. */
  async exportZip(): Promise<{ name: string; files: Record<string, Buffer> }> {
    return this.downloadedZip(() => this.exportButton.click())
  }

  /**
   * Exports with ⌘S / Ctrl+S, pressed in a field of the form, as someone still typing would. The
   * app hears the key on the window, wherever the focus is.
   */
  async exportWithShortcut(from: ReportField): Promise<{ name: string; files: Record<string, Buffer> }> {
    return this.downloadedZip(() => this.field(from).press('ControlOrMeta+S'))
  }

  private async downloadedZip(act: () => Promise<void>): Promise<{ name: string; files: Record<string, Buffer> }> {
    const [download] = await Promise.all([this.page.waitForEvent('download'), act()])
    const zip = unzipSync(readFileSync(await download.path()))
    return {
      name: download.suggestedFilename(),
      files: Object.fromEntries(Object.entries(zip).map(([path, bytes]) => [path, Buffer.from(bytes)])),
    }
  }

  field(label: ReportField): Locator {
    return this.form.getByRole('textbox', { name: label, exact: true })
  }

  step(n: number): Locator {
    return this.form.getByRole('textbox', { name: `Step ${n}`, exact: true })
  }

  /** The names in the attachments list, in order. */
  attachmentNames(): Locator {
    return this.attachments.getByRole('listitem')
  }

  removeAttachmentButton(name: string): Locator {
    return this.attachments.getByRole('button', { name: `Remove ${name}` })
  }

  async write(label: ReportField, text: string) {
    await this.field(label).fill(text)
  }

  async addStep(n: number, text: string) {
    await this.addStepButton.click()
    await this.step(n).fill(text)
  }

  /** Whether the page itself scrolls, rather than only the panels inside it. */
  async pageScrolls(): Promise<boolean> {
    return this.page.evaluate(() => {
      const page = document.scrollingElement ?? document.documentElement
      return page.scrollHeight > page.clientHeight
    })
  }

  /** Whether the preview shows all its text, without a scroll bar of its own. */
  async previewShowsAllItsText(): Promise<boolean> {
    return this.markdown.evaluate((preview) => preview.scrollHeight <= preview.clientHeight + 1)
  }

  /** The text on the clipboard, read through the browser's clipboard. */
  async clipboardText(): Promise<string> {
    return this.page.evaluate(() => navigator.clipboard.readText())
  }
}
