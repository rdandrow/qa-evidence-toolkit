import type { Locator, Page } from '@playwright/test'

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
  readonly fillEnvironmentButton: Locator
  /** The redacted Markdown, as text. */
  readonly markdown: Locator
  /** The placeholders the preview highlights. */
  readonly redactions: Locator
  readonly copyButton: Locator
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
    this.fillEnvironmentButton = this.form.getByRole('button', { name: 'Fill from this machine' })
    // The preview is one block of text with no role of its own.
    this.markdown = this.panel.getByTestId('report-markdown')
    // A `<mark>` has no implicit role in Chromium's accessibility tree, so no role locator finds it.
    this.redactions = this.markdown.locator('mark')
    this.copyButton = this.panel.getByRole('button', { name: 'Copy Markdown' })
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

  /** Whether the preview shows all its text, without a scroll bar of its own. */
  async previewShowsAllItsText(): Promise<boolean> {
    return this.markdown.evaluate((preview) => preview.scrollHeight <= preview.clientHeight + 1)
  }

  /** The text on the clipboard, read through the browser's clipboard. */
  async clipboardText(): Promise<string> {
    return this.page.evaluate(() => navigator.clipboard.readText())
  }
}
