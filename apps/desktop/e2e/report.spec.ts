import { pair } from './data/samples'
import { expect, test } from './fixtures'

test.describe('Report', () => {
  test('takes the annotated comparison to a new report', async ({ compare, report, page }) => {
    await compare.loadPair(pair)
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })

    await report.startReportButton.click()

    await expect(report.reportTab).toHaveAttribute('aria-selected', 'true')
    await expect(page).toHaveTitle('Report - QA Evidence Toolkit')
    await expect(report.field('Title')).toHaveValue('Expected vs Actual')
    await expect(report.attachmentNames()).toHaveText([
      new RegExp(`^${pair.expected.name}Screenshot, ${pair.expected.width} × ${pair.expected.height}`),
      new RegExp(`^${pair.actual.name}Screenshot, ${pair.actual.width} × ${pair.actual.height}`),
      /^comparison-\d{4}-\d{2}-\d{2}-\d{4}\.pngAnnotated comparison, \d+ × \d+/,
    ])
    // Filled from this machine; what it says depends on where the test runs.
    await expect(report.field('OS')).not.toHaveValue('')
    await expect(report.markdown).toContainText('# Expected vs Actual')
    await expect(report.markdown).toContainText(`[${pair.expected.name}](${pair.expected.name}): screenshot`)
  })

  test('shows the report redacted as it is written, and copies it that way', async ({ report }) => {
    await report.reportTab.click()
    await report.startBlankButton.click()

    await report.write('Title', 'Save fails for qa@example.com')
    await report.write('Actual', 'The request to https://example.test/save?token=abc123 returns 500')
    await report.addStep(1, 'Sign in as qa@example.com')

    // In the template's order: the title, the summary (the title again, while it's empty), the
    // steps, then Actual. Each rule numbers its own values.
    await expect(report.redactions).toHaveText([
      '[REDACTED:email-1]',
      '[REDACTED:email-1]',
      '[REDACTED:email-1]',
      '[REDACTED:url-token-1]',
    ])
    await expect(report.markdown).not.toContainText('qa@example.com')
    await expect(report.markdown).not.toContainText('abc123')

    await report.copyButton.click()

    await expect.poll(() => report.clipboardText()).toMatch(/^# Save fails for \[REDACTED:email-1\]\n/)
    const copied = await report.clipboardText()
    expect(copied).toBe(await report.markdown.textContent())
    expect(copied).not.toContain('qa@example.com')
  })

  test('puts this machine back in the environment over what was typed, and leaves the URL', async ({ compare, report }) => {
    await report.reportTab.click()
    await report.startBlankButton.click()
    await expect(report.field('OS')).not.toHaveValue('')
    const detected = await report.field('OS').inputValue()
    await report.write('OS', 'Windows 95')
    await report.write('URL', 'https://example.test/settings')

    await report.useThisMachineButton.click()

    await expect(report.field('OS')).toHaveValue(detected)
    await expect(report.field('URL')).toHaveValue('https://example.test/settings')
    await expect(compare.exportStatus).toHaveText(/^Set the OS( and browser)? from this machine/)
  })

  test('keeps the report and the comparison while switching between the tabs', async ({ compare, report }) => {
    await compare.loadPair(pair)
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
    await report.startReportButton.click()
    await report.write('Summary', 'The Save button moves')

    await report.compareTab.click()
    await compare.canvasSettled()

    await expect.poll(async () => (await compare.state()).annotations).toHaveLength(1)
    await expect(report.updateReportButton).toBeVisible()

    await report.reportTab.click()

    await expect(report.field('Summary')).toHaveValue('The Save button moves')
  })

  test('brings the comparison into the report again, keeping what was written', async ({ compare, report }) => {
    await compare.loadPair(pair)
    await report.startReportButton.click()
    await report.write('Title', 'Save button moves')
    await report.removeAttachmentButton(pair.actual.name).click()
    await expect(report.attachmentNames()).toHaveCount(2)

    await report.compareTab.click()
    await report.updateReportButton.click()

    await expect(report.field('Title')).toHaveValue('Save button moves')
    await expect(report.attachmentNames()).toHaveCount(3)
  })

  test.describe('in a short window', () => {
    test.use({ viewport: { width: 1234, height: 742 } })

    test('scrolls the fields and the preview inside their panels, never the page', async ({ report }) => {
      await report.reportTab.click()
      await report.startBlankButton.click()
      const lines = Array.from({ length: 8 }, (_, i) => `Line ${i + 1}`).join('\n')

      for (const field of ['Expected', 'Actual', 'Notes'] as const) await report.write(field, lines)

      await expect(report.markdown).toContainText('Line 8')
      await expect.poll(() => report.pageScrolls()).toBe(false)
    })
  })

  test.describe('in a narrow window', () => {
    test.use({ viewport: { width: 900, height: 700 } })

    test('puts the preview under the fields, at its full height', async ({ report }) => {
      await report.reportTab.click()
      await report.startBlankButton.click()
      await report.write('Title', 'Save button moves')

      await expect(report.markdown).toContainText('# Save button moves')
      await expect.poll(() => report.previewShowsAllItsText()).toBe(true)
    })
  })
})
